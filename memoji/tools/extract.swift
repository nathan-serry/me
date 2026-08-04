//
//  extract.swift — dump every frame of an alpha video as transparent PNGs.
//
//  FFmpeg cannot do this: it drops the alpha channel of Apple's HEVC-with-alpha
//  Memoji recordings. AVFoundation reads them natively, which is the whole point
//  of this tool. The approach (32BGRA sample buffers -> CIImage -> RGBA16 PNG)
//  comes from Reuben's uPVC: https://github.com/reubn/uPVC (MIT).
//
//  Rewritten here for async track loading (Swift 6), an explicit output
//  directory, zero-padded filenames that sort correctly, and a frame-rate report.
//
//  Build:  swiftc -O memoji/tools/extract.swift -o memoji/tools/extract
//  Run:    memoji/tools/extract <video> <output-dir> [stride]
//

import AVFoundation
import CoreImage
import Foundation

struct StderrStream: TextOutputStream {
    func write(_ string: String) { FileHandle.standardError.write(Data(string.utf8)) }
}
var errOut = StderrStream()

func fail(_ message: String) -> Never {
    print("extract: \(message)", to: &errOut)
    exit(1)
}

let args = Array(CommandLine.arguments.dropFirst())
guard args.count >= 2 else {
    fail("usage: extract <video> <output-dir> [stride]\n  stride 1 (default) keeps every frame")
}

let videoURL = URL(fileURLWithPath: args[0])
let outputDir = URL(fileURLWithPath: args[1], isDirectory: true)
let stride = args.count > 2 ? (Int(args[2]) ?? 1) : 1
guard stride >= 1 else { fail("stride must be >= 1") }
guard FileManager.default.fileExists(atPath: videoURL.path) else {
    fail("no such file: \(videoURL.path)")
}

// Top-level code cannot await directly, so the work runs in a Task the main
// thread waits on.
let done = DispatchSemaphore(value: 0)
var exitCode: Int32 = 0

Task {
    do {
        let asset = AVURLAsset(url: videoURL)
        guard let track = try await asset.loadTracks(withMediaType: .video).first else {
            fail("no video track in \(videoURL.lastPathComponent)")
        }

        let fps = try await track.load(.nominalFrameRate)
        let size = try await track.load(.naturalSize)
        let duration = try await asset.load(.duration).seconds

        // 32BGRA is what makes the alpha channel survive. Anything else and the
        // background comes back black.
        let output = AVAssetReaderTrackOutput(
            track: track,
            outputSettings: [String(kCVPixelBufferPixelFormatTypeKey): NSNumber(value: kCVPixelFormatType_32BGRA)]
        )
        let reader = try AVAssetReader(asset: asset)
        guard reader.canAdd(output) else { fail("reader rejected the video track") }
        reader.add(output)

        try FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)

        guard let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) else {
            fail("could not create the sRGB colour space")
        }
        let context = CIContext()

        print("source : \(videoURL.lastPathComponent)")
        print("size   : \(Int(size.width))x\(Int(size.height))")
        print("fps    : \(fps)")
        print("length : \(String(format: "%.3f", duration))s")
        print("stride : every \(stride) frame(s)")

        reader.startReading()

        var readIndex = 0    // position in the source video
        var written = 0      // PNGs actually written
        while let sample = output.copyNextSampleBuffer() {
            defer { readIndex += 1 }
            guard readIndex % stride == 0,
                  let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }

            let image = CIImage(cvPixelBuffer: buffer)
            let name = String(format: "frame-%05d.png", readIndex)
            // RGBA16 keeps the extraction lossless; compression happens later.
            try context.writePNGRepresentation(
                of: image,
                to: outputDir.appendingPathComponent(name),
                format: .RGBA16,
                colorSpace: colorSpace
            )
            written += 1
        }

        if reader.status == .failed {
            fail("reader failed: \(reader.error?.localizedDescription ?? "unknown error")")
        }

        print("frames : \(readIndex) read, \(written) written -> \(outputDir.path)")
        // Frames are named by their position in the source video, so the numbers
        // stay meaningful when picking loop points even with stride > 1.
    } catch {
        print("extract: \(error.localizedDescription)", to: &errOut)
        exitCode = 1
    }
    done.signal()
}

done.wait()
exit(exitCode)
