# Table Rally

A browser-based 3D table tennis arcade game with solo CPU play and private online 1 vs 1 rooms. The court and players are rendered in perspective. Both modes use the same ball simulation.

## Player model

The supplied GLB contains one static mesh, zero skins and zero animation clips. The original is unchanged. The game uses a separate generated 17-joint rig with spatially estimated skin weights, plus procedural movement for steps, tracking and swings. This is an approximate rig and can show deformation artifacts.

WebGL 2 is required for the supplied model. The game falls back to the procedural player when the model cannot load. To regenerate the rig files, install Python and NumPy, then run `python build-rig.py`.

## Rules and physics

Singles play includes a visible service toss, service bounce order, net lets on otherwise legal serves, legal net returns, out balls, volleys, double bounces, spin, and win-by-two scoring. Service changes every two points and every point after 10–10. The game also supports the expedite system after ten minutes when applicable.

Ball motion uses gravity, a 40 mm ball, table bounce, spin-dependent flight and rebound, and a net collision model. The simulation uses approximate material behavior and arcade paddle speeds. Service technique is automated. Doubles, umpire judgments, equipment checks, and physical player faults such as a free hand touching the table are outside this singles game.

The rules reference is the [ITTF Laws of Table Tennis](https://documents.ittf.sport/sites/default/files/public/2022-02/ITTF_HB_2022_tc_v1_0.pdf#page=37).

## Run

Install Node.js 18 or newer, then open PowerShell in this folder and run

    npm start

Open http://localhost:3000 in your browser.

## Play

Choose Solo practice and select Start match. Move with WASD or the arrow keys. Right-click the court for a fast power shot, left-click for a slow shot, or press Space for a normal flat drive. Move your paddle into the ball's path and swing. The first player to 11 points wins, with a two-point lead required. Touch devices have on-screen controls.

The pointer marker follows the cursor across the page. Move your player with WASD or the arrow keys. Hover over the opponent's half to aim your return. Touch the opponent's half to aim and play a slow shot, or use the on-screen Swing button for a normal shot.

## Multiplayer

Choose Online 1 vs 1 and create a room. Share the room code or copy the invite link. Your friend opens the same server address and joins using the code. The match starts when both players connect.

For two devices on the same Wi-Fi, open the host computer's LAN address with port 3000. For internet play, deploy the Node.js server to a publicly reachable host and share its URL. A localhost invite only works on the host computer. The server accepts the PORT environment variable.

## Check

Run `node smoke-test.js` to verify the page and room creation locally. Run `node shots-test.js` to check shot returns and speed differences.
