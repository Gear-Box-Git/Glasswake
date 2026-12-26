# 3. Menus

- **Drawn on the canvas, like the game.** One look, one lettering, and no web page controls. The cost is that screen readers cannot read the menus.
- **One column of rows.** Every screen is the same `Menu`, so up, down, left, right, accept and back are enough for keys, gamepads and the mouse. The selected row is turned inside out and does not rely on colour.
- **Menus use their own scale.** The arena keeps its 16 by 9 shape. Menus are laid out 1000 x 900 in the middle of the window, so text stays large in tall and square windows.
- **A rider is one choice.** A set of keys, a gamepad or a rival level. A device another rider holds is not offered, so two people can never share controls.
- **Someone alone on the first two key sets can use both.**
- **Changing a key swaps.** If the key already has a job, that job gets the old key. Escape and P always pause, so they cannot be given another job.
- **Nothing is a dead switch.** A setting is shown only once it does something.
- **After a pause there is a short "Get ready"**, because a cycle that moves at once is unfair.
- **When only rivals are left**, Enter plays the rest of the round five times faster. It is not skipped, so the result is the one that would have happened.
- **Full screen** can only start from a key or mouse press. If it was on last time, it returns on the first press.
