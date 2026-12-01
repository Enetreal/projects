Lagos Life Simulator — v0.2.0
A mobile-first, single-player 2.5D/isometric life-simulation prototype covering representative districts across Lagos.
What is playable
Move around the first Ikeja neighbourhood with an on-screen touch joystick or WASD/arrow keys.
Explore your small apartment, Mama Titi's Store, Ikeja Job Centre, Allen Bus Stop and a community clinic.
Travel through Apapa, Lagos Island, Victoria Island, Ikoyi, Yaba, Surulere, Ikeja, Maryland, Gbagada, Lekki Phase 1, Ajah and Festac.
Visit office landmarks including Marina Towers, VI Business Centre, Alausa Secretariat, Yaba Tech Hub, Lekki Startup Campus and Ajah Trade Centre.
Start with ₦100,000 and a small apartment.
Progress through four levels: learn the neighbourhood, accept a parcel-delivery job, complete a clinic check-up and then explore freely.
Accept a parcel-delivery job, collect the parcel and deliver it for ₦15,000.
Watch live traffic loop through clear roads and pedestrians move around the neighbourhood.
Rest at home to restore energy.
Follow pulsing objective waypoints and save progress locally in the browser, including automatic saves.
Listen to generated background music with the top-bar music control.
Complete the local registration form and calculated 18+ age verification before entering the simulator.
Run it
Quickest option
Open index.html in a modern browser. The game uses vanilla JavaScript and Canvas; it has no build step and no external libraries.
Recommended local server
Some mobile browsers handle local files differently. Serve the folder with the included Node backend:
npm start
Then open http://localhost:3000 on the same device. The backend stores account records and cloud saves in the local `data/` folder.

Backend API
The dependency-free Node server in `server.js` provides:
- `GET /api/health` — service health check.
- `POST /api/register` — creates an account from the client-side password hash.
- `POST /api/login` — returns a bearer session token.
- `GET /api/save` — loads the authenticated player's cloud save.
- `PUT /api/save` — stores the authenticated player's game state.

Run `npm run check` to validate both the game and backend scripts.

Deploy to Cloudflare Pages
The Pages build publishes only `index.html`, `game.js` and `style.css`. The Node API and local JSON data files are not included in the public site.

1. Install the project dependencies if needed, then authenticate Wrangler with `npx wrangler login`.
2. Run `npm run deploy` from this folder. Wrangler creates the Pages project on the first deploy and prints its public URL.

Alternatively, run `npm run build` and upload the generated `dist/` folder as a Pages Direct Upload in the Cloudflare dashboard. No build command is needed in the dashboard when uploading the folder directly.

On Cloudflare Pages the game remains a local single-player preview: profiles and progress are stored in the player's browser. The Node API's account registration and cloud-save endpoints require a separate server or a Cloudflare Workers/D1 implementation and are not deployed by this static setup.
Controls
Drag the circular joystick at the bottom-left to walk, or use WASD/arrow keys on desktop.
Walk close to a building and tap the gold action button.
Use the menu in the top-right to view help, profile, save or restart.
Project files
index.html — game screen and interface
style.css — responsive mobile UI
game.js — world rendering, movement, interactions, mission and local save system
Current prototype limitations
This is a compact single-player release, not the complete game. The world is a hand-drawn canvas scene with isometric projection, not a streamed 3D world. The Lagos districts are a compact fictionalised layout. Vehicles and pedestrians are ambient traffic, while driving, combat, rent cycles, expanded office jobs and multiplayer are not implemented yet. The backend is intended for local development and does not yet include production deployment, email verification or a database.
Next development milestones
Improve the map and add collision boundaries, animated traffic and walking NPCs.
Add vehicle entry/exit and a simple driving system.
Add more jobs, expenses, shops, property upgrades and character customisation.
Add multiplayer using a server-authoritative real-time layer (e.g. Socket.IO).