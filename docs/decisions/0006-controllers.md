# 6. Controllers

- **The stick steers left and right**, like the keys. Pushing it towards a direction does not turn the cycle to face there: that would let a gamepad do things a keyboard cannot.
- **Buttons go by position, not letter**, so they are the same on every make. The left hand pinches (left bumper, left trigger, bottom and left buttons) and the right hand breaks (right bumper, right trigger, right and top buttons). The numbers for the stick are in `SIM.stick`.
- **A lost controller stops the match for everyone.** When it is back there is a short count before riding on, because nobody can react to a moving cycle straight away. Someone can also choose to ride on without it.
- **Whose controller is it?** Two of the same model cannot be told apart. If one player is waiting, a controller plugged in since then is theirs at once. Otherwise it takes a button press.
- **Controllers are ignored for a moment after the ride stops**, because Pinch and Break share buttons with menus. Otherwise a late press quits or restarts the match for everyone.
- **Controllers do nothing while another window has focus.** They would otherwise steer the game from inside another program.
- **Controllers without the web's standard layout** can steer with the stick and use the buttons, but their d-pad is ignored, because its numbers differ from model to model. On some, Start may not be where we look for it either.
