Lagos Life Simulator — v0.1.0
A mobile-first, single-player 2.5D/isometric life-simulation prototype set in Ikeja, Lagos.
What is playable
Move around the first Ikeja neighbourhood with an on-screen touch joystick.
Explore your small apartment, Mama Titi's Store, Ikeja Job Centre, Allen Bus Stop and a community clinic.
Start with ₦100,000 and a small apartment.
Accept a parcel-delivery job, collect the parcel and deliver it for ₦15,000.
Rest at home to restore energy.
Save progress locally in the browser.
Run it
Quickest option
Open index.html in a modern browser. The game uses vanilla JavaScript and Canvas; it has no build step and no external libraries.
Recommended local server
Some mobile browsers handle local files differently. Serve the folder over HTTP instead:
# Python 3
python -m http.server 8000
Then open http://localhost:8000 on the same device. For an Android phone, you can use a code editor with a built-in preview/server, or deploy the folder to a static host.
Controls
Drag the circular joystick at the bottom-left to walk.
Walk close to a building and tap the gold action button.
Use the menu in the top-right to view help, profile, save or restart.
Project files
index.html — game screen and interface
styles.css — responsive mobile UI
game.js — world rendering, movement, interactions, mission and local save system
Current prototype limitations
This is the first playable slice, not the complete game. The world is a hand-drawn canvas scene with isometric projection, not a streamed 3D world. The first neighbourhood is a compact fictionalised Ikeja layout. Vehicles and pedestrians are decorative; driving, traffic AI, combat, rent cycles, expanded jobs, audio, cloud saves and multiplayer are not implemented yet.
Next development milestones
Improve the map and add collision boundaries, animated traffic and walking NPCs.
Add vehicle entry/exit and a simple driving system.
Add more jobs, expenses, shops, property upgrades and character customisation.
Add a backend account system and cloud saves.
Add multiplayer using a server-authoritative real-time layer (e.g. Socket.IO).