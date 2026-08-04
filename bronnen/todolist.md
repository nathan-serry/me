HANDOFF.md

1. Goal
    - exact final behaviour
    - reference implementation
    - what NOT to change

2. Existing project assumptions
    - React
    - Next.js/Vite
    - asset folders
    - where component belongs

3. Asset pipeline
   3.1 extracting frames
   3.2 converting to webp
   3.3 naming convention
   3.4 directory structure

4. React implementation
   4.1 Image preloading
   4.2 placeholder frame
   4.3 loading strategy
   4.4 cancellation strategy
   4.5 state management

5. Cursor tracking
    - mouse normalization
    - frame selection
    - smoothing

6. Rendering
    - CSS
    - transparency
    - pointer events
    - scaling

7. Performance requirements

8. Mobile behaviour

9. Things to avoid
   (VERY important)

   explicit "DO NOT" section that prevents the coding model from getting creative:
    Do not use video playback.
    Do not use <canvas> unless explicitly required.
    Do not introduce Three.js.
    Do not attempt to reconstruct the avatar as a 3D model.
    Do not redesign the interaction.
    Do not replace the frame-based approach with CSS transforms.

10. Acceptance criteria

11. Stretch goals (disabled)

-----------------------------------

* **Project overview**

    * Exactly what is being built.
    * What the final user experience should feel like.
    * A description of the interaction from the user's perspective.
    * A list of explicit non-goals (things the agent must not implement).

* **Reference implementation analysis**

    * A breakdown of the original article into the implementation decisions that actually matter.
    * Identification of all the dead ends in the article (video scrubbing, FFmpeg attempts, etc.) so the model never wastes time reproducing them.
    * Explanation of *why* the author ultimately switched to frame swapping.

* **Complete architecture**

    * Directory structure.
    * Asset structure.
    * Naming conventions.
    * Component hierarchy.
    * State ownership.
    * Event flow.
    * Rendering pipeline.
    * Data flow diagram.
    * Sequence diagram for page load.

* **Asset generation pipeline**

    * The Swift extraction utility.
    * How it should be compiled.
    * Expected input.
    * Expected output.
    * Expected folder structure.
    * Validation checks.
    * Failure modes.
    * What to do if extraction fails.
    * How transparency should be verified.
    * How every-third-frame selection should work.
    * Compression commands.
    * Quality settings.
    * File naming conventions.

* **Implementation order**

    * Exactly which task must be completed before another.
    * Which parts can be stubbed.
    * Which parts should never be started until prerequisites are complete.

* **Image loading subsystem**

    * Preload algorithm.
    * Placeholder strategy.
    * Image decoding.
    * Progressive enhancement.
    * Cancellation logic.
    * Timeout behaviour.
    * Memory considerations.
    * Browser compatibility.

* **Cursor tracking**

    * Mouse normalization.
    * Coordinate system.
    * Mapping algorithm.
    * Frame interpolation.
    * Smoothing.
    * Handling window resize.
    * Leaving/entering viewport.
    * Mobile touch behaviour.
    * Edge cases.

* **Rendering**

    * CSS requirements.
    * Layering.
    * Transparency.
    * Object fit.
    * High DPI displays.
    * Responsive scaling.
    * Z-index behaviour.
    * Pointer events.

* **Performance**

    * Maximum acceptable bundle size.
    * Maximum frame count.
    * Target FPS.
    * Memory budget.
    * Browser caching strategy.
    * Lazy loading requirements.

* **Testing**

    * Unit tests.
    * Manual QA checklist.
    * Browser matrix.
    * Mobile testing.
    * Failure scenarios.
    * Acceptance criteria.

* **Forbidden implementation decisions**

    * Explicit "DO NOT" section that prevents the coding model from getting creative:

        * Do not use video playback.
        * Do not use `<canvas>` unless explicitly required.
        * Do not introduce Three.js.
        * Do not attempt to reconstruct the avatar as a 3D model.
        * Do not redesign the interaction.
        * Do not replace the frame-based approach with CSS transforms.

* **Future improvements (not to be implemented)**

    * Sprite sheets.
    * 2D angle grid.
    * Full 3D.
    * WebGPU.
    * Better compression.
    * Idle animations.
    * Blink animations.

---