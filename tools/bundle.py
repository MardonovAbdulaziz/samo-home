#!/usr/bin/env python3
"""Bundle the whole Samo-home prototype into ONE self-contained HTML file.

- CSS, JS and image assets are inlined (assets → data: URIs).
- The 5 pages become routes inside the file: index.html#/device.html?id=…
  Navigation (links, UI.go, Back) switches the route and reloads the file,
  so every page runs exactly as in the multi-file version (state lives in localStorage).

Usage:  python3 tools/bundle.py                     → dist/samo-home.html
        python3 tools/bundle.py --edition curtain   → dist/samo-home-curtains.html (curtains only)
        python3 tools/bundle.py --edition relay     → dist/samo-home-relays.html (relays only)
        python3 tools/bundle.py --edition contact   → dist/samo-home-contact.html (door / window sensors only)
        python3 tools/bundle.py --edition light     → dist/samo-home-lights.html (lights only)
        python3 tools/bundle.py --edition climate   → dist/samo-home-climate.html (temperature & humidity sensors only)
        python3 tools/bundle.py --edition motion    → dist/samo-home-motion.html (motion sensors only)
        python3 tools/bundle.py --edition plug      → dist/samo-home-plugs.html (smart plugs and sockets only)
        python3 tools/bundle.py --edition leak      → dist/samo-home-leak.html (water leak sensors only)
        python3 tools/bundle.py --edition smoke     → dist/samo-home-smoke.html (smoke detectors only)
        python3 tools/bundle.py --edition lock|valve|gas|air|presence|vibration|meter|ir → one file per wave-2 device
        python3 tools/bundle.py --edition steppers  → dist/samo-home-steppers.html (VARIANT: − value + on Home tiles for thermostats
                                                      and dimmable lights; js/devices/thermostat.js + js/variant-steppers.js load only here)
        python3 tools/bundle.py --edition logic     → dist/samo-home-logic.html (VARIANT: scenario builder from the Concept Logic Builder v2 —
                                                      js/logic/* replace js/scenarios.js and the Scenarios pages, css/variant-logic.css)
        python3 tools/bundle.py --variant hig       → dist/samo-home-hig.html (all devices; Apple iOS 26 HIG + Liquid Glass controls,
                                                      css/variant-hig.css; home tiles and device cards untouched, main build untouched)
        python3 tools/bundle.py --variant glass     → dist/samo-home-glass.html (all devices; device-page surfaces in the
                                                      Figma remote style 5767:16508 — css/variant-glass.css, main build untouched)
"""
import hashlib, re
import base64, json, mimetypes, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist' / 'samo-home.html'

# Editions: one device type only, for sending to a client. Own localStorage key and demo data.
EDITIONS = {
    'relay': {
        'out': 'samo-home-relays.html', 'title': 'Samo-home · Relays', 'types': ['relay'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }];
      const R = Devices.relay;
      const devices = [
        { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false },
        R.create('tuya2', { name: 'Living room lights', roomId: 'r-living', channelNames: ['Ceiling', 'Hall'] }),
        R.create('touch3', { name: 'Wall switch', roomId: 'r-living', channelNames: ['Light 1', 'Light 2', 'Light 3'] }),
        R.create('aqara', { name: 'Kitchen relay', roomId: 'r-kitchen', channelNames: ['Light', 'Boiler'] }),
        R.create('tuya1', { name: 'Bedroom light', roomId: 'r-bedroom' }),
        R.create('din', { name: 'Water heater', roomId: 'r-bedroom' }),
      ];
      devices.forEach((d) => { d.isNew = false; });
      return { home: { name: 'My Home' }, rooms, devices, notifications: 0 };
    }''',
    },
    'curtain': {
        'out': 'samo-home-curtains.html', 'title': 'Samo-home · Curtains', 'types': ['curtain'], 'v': 2,
        # one room, every curtain type and state (user, 2026-11-18): left, right, middle, roller, two on one module,
        # not set up, blocked, offline. Tap a tile's open / close to see the move and the running %.
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }];
      const C = Devices.curtain, R = 'r-living';
      const done = (d, q, style) => { if (style) d.settings.openingStyle = style; d.curtains.forEach((m, i) => { m.calibrated = true; m.q = Array.isArray(q) ? q[i] : q; m.ctime = 8; }); d.isNew = false; return d; };
      const left = done(C.create('aqb1', { name: 'Left curtain', roomId: R }), 40, 'left');
      const right = done(C.create('mod', { name: 'Right curtain', roomId: R }), 100, 'right');
      const middle = done(C.create('tuya', { name: 'Middle curtain', roomId: R }), 0, 'center');
      const roller = done(C.create('roller', { name: 'Roller blind', roomId: R }), 60, 'roller');
      const dual = done(C.create('dual', { name: 'Bay windows', roomId: R, channelNames: ['Left window', 'Right window'] }), [0, 75], 'left');
      const fresh = C.create('aqc3', { name: 'New curtain', roomId: R });   // not set up yet → shows the setup flow
      fresh.features = Object.keys(C.F).filter((k) => !['tilt', 'switchType', 'childLock', 'indicator', 'motorMode', 'step'].includes(k));
      C.applyDefaults(fresh); fresh.isNew = false;
      const blocked = done(C.create('roller', { name: 'Balcony blind', roomId: R }), 45, 'roller'); blocked.curtains[0].fault = true;
      const offline = done(C.create('aqb1', { name: 'Study curtain', roomId: R }), 30, 'left'); offline.online = false;
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: R, model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, left, right, middle, roller, dual, fresh, blocked, offline], notifications: 0 };
    }''',
    },
    'contact': {
        'out': 'samo-home-contact.html', 'title': 'Samo-home · Door & window sensors', 'types': ['contact'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }];
      const C = Devices.contact;
      const front = C.create('aqara', { name: 'Front door', roomId: 'r-living' }); front.features.push('tamper');
      const balcony = C.create('bosch', { name: 'Balcony door', roomId: 'r-living' }); balcony.display = 'door'; balcony.icon = 'dev-window-2'; balcony.features.push('climate');
      const fridge = C.create('sonoff', { name: 'Fridge', roomId: 'r-kitchen' }); fridge.display = 'other'; fridge.icon = 'dev-fridge'; fridge.settings.openTooLong = { on: true, min: 2 };
      const win = C.create('handle', { name: 'Bedroom window', roomId: 'r-bedroom' });
      const devs = [front, balcony, fridge, win]; devs.forEach((d) => { C.applyDefaults(d); d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'light': {
        'out': 'samo-home-lights.html', 'title': 'Samo-home · Lights', 'types': ['light'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-hall', name: 'Hallway' }];
      const L = Devices.light;
      const hue = L.create('hue', { name: 'Living room lamp', roomId: 'r-living' }); hue.channels[0].on = true;
      const dim = L.create('moes3', { name: 'Ceiling', roomId: 'r-living' });
      const ikea = L.create('ikea', { name: 'Bedside lamp', roomId: 'r-bedroom' });
      const aqara = L.create('aqarat1', { name: 'Hallway', roomId: 'r-hall' });
      const devs = [hue, dim, ikea, aqara]; devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'climate': {
        'out': 'samo-home-climate.html', 'title': 'Samo-home · Temperature sensors', 'types': ['climate'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-bath', name: 'Bathroom' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-nursery', name: 'Nursery' }];
      const C = Devices.climate;
      const bed = C.create('sonoffd', { name: 'Bedroom climate', roomId: 'r-bedroom' });
      const bath = C.create('tuyaal', { name: 'Bathroom', roomId: 'r-bath' }); Object.assign(bath.room, { t: 24.6, h: 62 }); Object.assign(bath.st, { t: 24.6, h: 62 });
      const fridge = C.create('probe', { name: 'Kitchen & fridge', roomId: 'r-kitchen' });
      const nursery = C.create('aqara', { name: 'Nursery', roomId: 'r-nursery' }); nursery.settings.alerts = { on: true, tlow: 20, thigh: 24, hlow: 35, hhigh: 65 };
      const devs = [bed, bath, fridge, nursery]; devs.forEach((d) => { C.applyDefaults(d); d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-bedroom', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'motion': {
        'out': 'samo-home-motion.html', 'title': 'Samo-home · Motion sensors', 'types': ['motion', 'light'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-hall', name: 'Hallway' }, { id: 'r-living', name: 'Living Room' }, { id: 'r-bedroom', name: 'Bedroom' }];
      const M = Devices.motion, L = Devices.light;
      const hallLight = L.create('aqarat1', { name: 'Hall light', roomId: 'r-hall' });
      const hall = M.create('hue', { name: 'Hallway motion', roomId: 'r-hall' }); hall.settings.motionLight.target = { id: hallLight.id, ch: 0 };
      const living = M.create('p1', { name: 'Living room motion', roomId: 'r-living' }); living.settings.motionLight.on = false;
      const bed = M.create('sonoff', { name: 'Bedroom motion', roomId: 'r-bedroom' }); bed.settings.motionLight.on = false;
      const garage = M.create('tuyab', { name: 'Back door', roomId: 'r-hall' });
      const devs = [hall, hallLight, living, bed, garage]; devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-hall', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'plug': {
        'out': 'samo-home-plugs.html', 'title': 'Samo-home · Smart plugs', 'types': ['plug'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-living', name: 'Living Room' }, { id: 'r-bedroom', name: 'Bedroom' }];
      const P = Devices.plug;
      const washer = P.create('third', { name: 'Washing machine', roomId: 'r-kitchen' }); washer.channels[0].display = 'switch'; washer.channels[0].icon = 'dev-washing';
      const kettle = P.create('double', { name: 'Kitchen socket', roomId: 'r-kitchen', channelNames: ['Kettle', 'Toaster'] });
      const tv = P.create('tuya', { name: 'TV', roomId: 'r-living' });
      const strip = P.create('strip', { name: 'Desk strip', roomId: 'r-living' });
      const heater = P.create('sonoff', { name: 'Heater', roomId: 'r-bedroom' }); heater.channels[0].display = 'heater';
      const phone = P.create('aqara', { name: 'Phone charger', roomId: 'r-bedroom' });
      const devs = [washer, kettle, tv, strip, heater, phone]; devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-kitchen', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'leak': {
        'out': 'samo-home-leak.html', 'title': 'Samo-home · Water leak sensors', 'types': ['leak'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bath', name: 'Bathroom' }, { id: 'r-boiler', name: 'Boiler room' }, { id: 'r-dacha', name: 'Dacha' }];
      const L = Devices.leak;
      const sink = L.create('aqara', { name: 'Kitchen sink', roomId: 'r-kitchen' });
      const washer = L.create('third', { name: 'Washing machine', roomId: 'r-bath' });
      const boiler = L.create('bosch', { name: 'Boiler', roomId: 'r-boiler' });
      const dacha = L.create('frient', { name: 'Dacha bathroom', roomId: 'r-dacha' }); dacha.temp = 4.5;
      const devs = [sink, washer, boiler, dacha]; devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-kitchen', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'smoke': {
        'out': 'samo-home-smoke.html', 'title': 'Samo-home · Smoke detectors', 'types': ['smoke'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-hall', name: 'Hallway' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-boiler', name: 'Boiler room' }];
      const S = Devices.smoke;
      const kitchen = S.create('heiman', { name: 'Kitchen smoke', roomId: 'r-kitchen' });
      const hall = S.create('xiaomi', { name: 'Hallway', roomId: 'r-hall' });
      const bed = S.create('tuyaalarm', { name: 'Bedroom', roomId: 'r-bedroom' });
      const boiler = S.create('combo', { name: 'Boiler room', roomId: 'r-boiler' });
      const devs = [kitchen, hall, bed, boiler]; devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-kitchen', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'lock': {
        'out': 'samo-home-locks.html', 'title': 'Samo-home · Door locks', 'types': ['lock'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.lock, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'valve': {
        'out': 'samo-home-valves.html', 'title': 'Samo-home · Valves & watering', 'types': ['valve'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.valve, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'gas': {
        'out': 'samo-home-gas.html', 'title': 'Samo-home · Gas & CO detectors', 'types': ['gas'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.gas, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'air': {
        'out': 'samo-home-air.html', 'title': 'Samo-home · Air quality', 'types': ['air'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.air, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'presence': {
        'out': 'samo-home-presence.html', 'title': 'Samo-home · Presence sensors', 'types': ['presence'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.presence, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'vibration': {
        'out': 'samo-home-vibration.html', 'title': 'Samo-home · Vibration sensors', 'types': ['vibration'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.vibration, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'meter': {
        'out': 'samo-home-meters.html', 'title': 'Samo-home · Energy meters', 'types': ['meter'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.meter, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'ir': {
        'out': 'samo-home-ir.html', 'title': 'Samo-home · IR remotes', 'types': ['ir'],
        'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }, { id: 'r-garden', name: 'Garden' }];
      const T = Devices.ir, ps = T.PRESETS.filter((p) => p.id !== 'all').slice(0, 4);
      const devs = ps.map((p, i) => { const d = T.create(p.id, { name: i ? `${T.defaultName} ${i + 1}` : T.defaultName, roomId: rooms[i % rooms.length].id }); d.isNew = false; return d; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
    'steppers': {
        # VARIANT (user, 2026-12-03, from the Home Assistant demo): − value + under the name on Home tiles, shown once the
        # device is on — thermostats (new type, js/devices/thermostat.js) and dimmable lights. Extra js/css load only here.
        'out': 'samo-home-steppers.html', 'v': 2, 'title': 'Samo-home · Tile steppers (variant)', 'types': ['thermostat', 'light', 'relay', 'curtain', 'plug', 'contact', 'climate'],
        'js': ['js/devices/thermostat.js', 'js/variant-steppers.js', 'js/variant-masonry.js'], 'css': ['css/variant-steppers.css'],
        'seed': r'''() => {
      // ONE group with every kind of tile (user, 2026-12-03: “plitkalarni bitta guruhga har xilidan qo'shgin”) — open rows,
      // closed rows, sliders, a 2-gang dimmer, relay, curtain, plug and sensors, so the masonry grid has mixed heights
      const rooms = [{ id: 'r-living', name: 'Living Room' }];
      const T = Devices.thermostat, L = Devices.light, R = Devices.relay, C = Devices.curtain;
      const floor = T.create('bht', { name: 'Floor heating', roomId: 'r-living' }); floor.target = 24; Object.assign(floor.st, { t: 22.6 }); floor.phys.t = 22.6;
      const lamp = L.create('hue', { name: 'Living room lamp', roomId: 'r-living' }); lamp.channels[0].on = true; lamp.channels[0].br = 70;
      const ceiling = L.create('dim2', { name: 'Ceiling', roomId: 'r-living', channelNames: ['Ceiling', 'Wall lights'] }); ceiling.channels[1].on = true; ceiling.channels[1].br = 40;
      const curtain = C.create('aqb1', { name: 'Curtain', roomId: 'r-living' }); curtain.settings.openingStyle = 'left'; curtain.curtains.forEach((m) => { m.calibrated = true; m.q = 60; m.ctime = 8; });
      const rad = T.create('aqarae1', { name: 'Bedroom radiator', roomId: 'r-living' }); rad.target = 21; rad.st.t = rad.phys.t = 20.2;
      const bedside = L.create('ikea', { name: 'Bedside lamp', roomId: 'r-living' });
      const bedLight = R.create('tuya1', { name: 'Bedroom light', roomId: 'r-living', channelNames: ['Bedroom light'] });
      const kRad = T.create('tv02', { name: 'Kitchen radiator', roomId: 'r-living' }); kRad.on = false; kRad.st.heating = false; kRad.st.valve = 0; kRad.st.t = kRad.phys.t = 19.1;
      const kLight = L.create('aqarat1', { name: 'Kitchen light', roomId: 'r-living' }); kLight.channels[0].on = true; kLight.channels[0].br = 100;
      const boiler = T.create('boiler', { name: 'Boiler', roomId: 'r-living' }); boiler.target = 21.5; boiler.st.t = boiler.phys.t = 21.6; boiler.st.heating = false;
      const hall = R.create('tuya1', { name: 'Hall light', roomId: 'r-living', channelNames: ['Hall light'] });
      const door = Devices.contact.create('aqara', { name: 'Front door', roomId: 'r-living' }); Devices.contact.applyDefaults(door);
      const temp = Devices.climate.create('aqara', { name: 'Temperature', roomId: 'r-living' }); Devices.climate.applyDefaults(temp);
      const tv = Devices.plug.create('tuya', { name: 'TV', roomId: 'r-living' }); tv.channels[0].on = true;
      const devs = [floor, lamp, ceiling, door, rad, curtain, bedside, kRad, tv, kLight, bedLight, boiler, temp, hall];
      [[tv, 'TV'], [bedLight, 'Bedroom light'], [hall, 'Hall light']].forEach(([d, n]) => { d.name = n; d.channels.forEach((c) => { c.name = n; }); });   // no prototype suffix (' s' / ' r') in this showcase
      devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    },
}
EDITIONS['logic'] = {
    # VARIANT (user, 2026-12-03): the Concept Logic Builder v2 (claude.ai artifact JSHAKX2KV3LkpBCM7NTpiW) as a scenario
    # builder — How it starts → Trigger + Only if → Then do + Close the loop; one metric at a time for sensors that
    # measure several things; a drawn wall switch + Once | Twice | Hold for button presses; a Buttons page per switch.
    # Forks: js/logic/*.js replace js/scenarios.js and the Scenarios pages here only — the main build is untouched.
    'out': 'samo-home-logic.html', 'v': 4, 'title': 'Samo-home · Scenario builder (variant)', 'types': ['light', 'relay', 'plug', 'curtain', 'contact', 'motion', 'climate', 'remote'],
    # (the builder, the Buttons page and js/devices/remote.js are in the main build since 2026-12-04 — this edition
    #  only keeps its own demo home and example scenarios)
    'seed': r'''() => {
      const rooms = [{ id: 'r-living', name: 'Living Room' }, { id: 'r-kitchen', name: 'Kitchen' }, { id: 'r-bedroom', name: 'Bedroom' }];
      const L = Devices.light, R = Devices.relay, P = Devices.plug, C = Devices.curtain;
      const lamp = L.create('hue', { name: 'Living room light', roomId: 'r-living' });
      const desk = L.create('ikea', { name: 'Desk lamp', roomId: 'r-living' });
      const curtain = C.create('aqb1', { name: 'Curtain', roomId: 'r-living' }); curtain.settings.openingStyle = 'left'; curtain.curtains.forEach((m) => { m.calibrated = true; m.q = 100; m.ctime = 8; });
      const tv = P.create('tuya', { name: 'TV', roomId: 'r-living' });
      const door = Devices.contact.create('aqara', { name: 'Front door', roomId: 'r-living' }); Devices.contact.applyDefaults(door);
      const motion = Devices.motion.create('p1', { name: 'Hall motion', roomId: 'r-living' }); motion.settings.motionLight.on = false;
      const hall = R.create('tuya1', { name: 'Hall light', roomId: 'r-living', channelNames: ['Hall light'] });
      // the 3-key wall switch of the doc's example: one key per light / fan, presses once, twice or held
      const sw = R.create('touch3', { name: 'Kitchen switch', roomId: 'r-kitchen', channelNames: ['Main lights', 'Under-cabinet', 'Extractor fan'] });
      const sensor = Devices.climate.create('aqara', { name: 'Bedroom climate', roomId: 'r-bedroom' }); Devices.climate.applyDefaults(sensor);
      const fan = P.create('sonoff', { name: 'Fan', roomId: 'r-bedroom' });
      // remote buttons, one of each shape people meet most (catalog: 1 button 277, 4 buttons 64, knobs 43, SOS)
      const RM = Devices.remote;
      const remote = RM.create('tuya4', { name: 'Living room switch', roomId: 'r-living' });
      const mini = RM.create('aqaramini', { name: 'Bedside button', roomId: 'r-bedroom' });
      const knob = RM.create('knob', { name: 'Kitchen knob', roomId: 'r-kitchen' }); knob.battery = 64;
      const sos = RM.create('sos', { name: 'SOS button', roomId: 'r-bedroom' });
      const devs = [lamp, desk, curtain, tv, door, motion, hall, sw, sensor, fan, remote, mini, knob, sos];
      [[tv, 'TV'], [hall, 'Hall light'], [fan, 'Fan'], [sw, 'Kitchen switch']].forEach(([d, n]) => { d.name = n; if (d.channels.length === 1) d.channels[0].name = n; });
      devs.forEach((d) => { d.isNew = false; });
      const hub = { id: 'd-hub', type: 'hub', name: 'T-HUB 320', roomId: 'r-living', model: 'T-HUB 320', manufacturer: 'Uztelecom', protocol: 'Ethernet (LAN)', online: true, showOnHome: false };
      return { home: { name: 'My Home' }, rooms, devices: [hub, ...devs], notifications: 0 };
    }''',
    # a few examples of every layer: a scene, Close the loop by a sensor value and by a timer, a button press
    'scenarios': r'''(st) => {
      const by = (n) => st.devices.find((d) => d.name === n) || {};
      const lamp = by('Living room light'), desk = by('Desk lamp'), curtain = by('Curtain'), tv = by('TV'), motion = by('Hall motion'), hall = by('Hall light'), sw = by('Kitchen switch'), sensor = by('Bedroom climate'), fan = by('Fan');
      return [
        { id: 's-movie', name: 'Movie time', icon: 'dev-tv-1', manual: true, on: true, home: true, when: [], only: [], log: [],
          do: [{ k: 'dev', id: curtain.id, ch: 0, to: 'pos', pos: 10 }, { k: 'dev', id: lamp.id, ch: 0, to: 'on', br: 20, col: '#ff2563', mode: 'hs' }, { k: 'dev', id: desk.id, ch: 0, to: 'off' }, { k: 'dev', id: tv.id, ch: 0, to: 'on' }] },
        { id: 's-warm', name: 'Too warm', icon: 'temperature', manual: false, on: true, only: [], log: [],
          when: [{ k: 'dev', id: sensor.id, ch: 0, m: 't', ev: 'above', v: 27 }], do: [{ k: 'dev', id: fan.id, ch: 0, to: 'on' }],
          close: { when: { k: 'dev', id: sensor.id, ch: 0, m: 't', ev: 'below', v: 25 }, do: [{ k: 'dev', id: fan.id, ch: 0, to: 'off' }] } },
        { id: 's-hall', name: 'Hall light', icon: 'dev-motion', manual: false, on: true, only: [], log: [],
          when: [{ k: 'dev', id: motion.id, ch: 0, ev: 'motion' }], do: [{ k: 'dev', id: hall.id, ch: 0, to: 'on' }],
          close: { when: { k: 'after', min: 5 }, do: [{ k: 'dev', id: hall.id, ch: 0, to: 'off' }] } },
        { id: 's-btn', name: 'Right button · twice', icon: 'dev-buttons', manual: false, on: true, only: [], log: [],
          when: [{ k: 'dev', id: sw.id, ch: 2, ev: 'press', v: 'double' }], do: [{ k: 'run', sid: 's-movie' }] },
        { id: 's-rm1', name: 'Button 1 · press once', icon: 'dev-buttons', manual: false, on: true, only: [], log: [],
          when: [{ k: 'dev', id: by('Living room switch').id, ch: 0, ev: 'press', v: 'single' }], do: [{ k: 'run', sid: 's-movie' }] },
        { id: 's-rm4', name: 'Everything off', icon: 'dev-buttons', manual: false, on: true, only: [], log: [],
          when: [{ k: 'dev', id: by('Living room switch').id, ch: 3, ev: 'press', v: 'hold' }], do: [{ k: 'dev', id: lamp.id, ch: 0, to: 'off' }, { k: 'dev', id: desk.id, ch: 0, to: 'off' }, { k: 'dev', id: tv.id, ch: 0, to: 'off' }] },
      ];
    }''',
}
PAGES = {  # route → page script
    'index.html': 'js/pages/home.js',
    'device.html': 'js/pages/device.js',
    'device-settings.html': 'js/pages/device-settings.js',
    'about-device.html': 'js/pages/about-device.js',
    'places.html': 'js/pages/places.js',
    'notifications.html': 'js/pages/notifications.js',
    'room.html': 'js/pages/room.js',
    'add-device.html': 'js/pages/add-device.js',
    'scenarios.html': 'js/pages/scenarios.js',
    'scenario.html': 'js/pages/scenario-edit.js',
    'buttons.html': 'js/pages/buttons.js',
}
CORE = ['js/icons.js', 'js/vendor/web-haptics.js', 'js/ui.js', 'js/devices/registry.js', 'js/devices/relay.js', 'js/devices/plug.js', 'js/devices/curtain.js', 'js/devices/contact.js', 'js/devices/light.js', 'js/devices/climate.js', 'js/devices/motion.js', 'js/devices/leak.js', 'js/devices/smoke.js', 'js/devices/kit.js', 'js/devices/lock.js', 'js/devices/valve.js', 'js/devices/gas.js', 'js/devices/air.js', 'js/presence-map.js', 'js/presence-art.js', 'js/devices/presence.js', 'js/devices/vibration.js', 'js/devices/meter.js', 'js/devices/ir.js', 'js/devices/remote.js', 'js/store.js', 'js/scenarios.js']
CSS = ['css/tokens.css', 'css/components.css']


def data_uri(rel):
    p = ROOT / rel
    mime = mimetypes.guess_type(p.name)[0] or 'application/octet-stream'
    if mime == 'image/svg+xml':
        return 'data:image/svg+xml;base64,' + base64.b64encode(p.read_bytes()).decode()
    return f'data:{mime};base64,' + base64.b64encode(p.read_bytes()).decode()


def inline_assets(text):
    # CSS refers to assets as ../assets/… (relative to css/) — the ../ goes with it
    return re.sub(r'(?:\.\./)?assets/[\w\-/]+\.(?:svg|png|jpg|jpeg|webp)', lambda m: data_uri(m.group(0).removeprefix('../')), text)


def js(rel):
    src = (ROOT / rel).read_text(encoding='utf-8')
    src = inline_assets(src)
    if rel == 'js/ui.js':
        # routing: query string comes from the hash route; go() switches route
        src = src.replace("const param = (k) => new URLSearchParams(location.search).get(k);",
                          "const param = (k) => new URLSearchParams(window.__ROUTE.search).get(k);", 1)
        src = src.replace("const go = (url) => { location.href = (window.SAMO_PREFIX && /^[\\w-]+\\.html/.test(url) ? window.SAMO_PREFIX : '') + url; };",
                          "const go = (url) => { window.__go(url); };", 1)
        assert '__ROUTE' in src and '__go' in src, 'ui.js routing patch failed'
    if rel in ('js/devices/relay.js', 'js/devices/plug.js', 'js/devices/curtain.js'):
        src = src.replace("location.href = 'index.html';", "window.__go('index.html');")
    return src.replace('</script', '<\\/script')


ROUTER = r"""
/* ---- single-file router: #/page.html?query ---- */
(() => {
  const PAGES = %s;
  // the route lives in the hash (#/device.html?id=…) and, as a backup, in window.name: hosts that run the
  // page in a sandboxed frame may drop a #/path hash on reload, window.name survives it
  const bag = () => { try { const o = JSON.parse(window.name || '{}'); if (o && o.samo) return o; } catch (e) {} return { samo: 1, local: {}, session: {} }; };
  const parse = () => {
    let h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    if (!/\.html/.test(h)) h = bag().route || '';
    const [file, search = ''] = h.split('?');
    const page = PAGES.includes(file) ? file : 'index.html';
    return { page, search: search ? '?' + search : '' };
  };
  window.__ROUTE = parse();
  window.__go = (url) => {
    const route = String(url).replace(/^\.?\//, ''), target = '#/' + route;
    const b = bag(); b.route = route; try { window.name = JSON.stringify(b); } catch (e) {}
    let hashed = false;
    try { if (location.hash !== target) { location.hash = target; hashed = location.hash === target; } } catch (e) {}
    if (!hashed) location.reload();   // hash set → the hashchange listener reloads
  };
  window.addEventListener('hashchange', () => location.reload());
  // relative links to other pages → routes (capture phase, before the app's handlers)
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank') return;
    const href = a.getAttribute('href');
    const m = /^(?:\.\/)?([\w-]+\.html)(\?.*)?$/.exec(href || '');
    if (!m || !PAGES.includes(m[1])) return;
    e.preventDefault();
    window.__go(m[1] + (m[2] || ''));
  }, true);
})();
"""


VARIANTS = {'glass': {'out': 'samo-home-glass.html', 'title': 'Samo-home · Glass variant', 'css': 'css/variant-glass.css',
                      'pre': "document.documentElement.classList.toggle('vg-device', window.__ROUTE.page === 'device.html');"},
            'hig': {'out': 'samo-home-hig.html', 'title': 'Samo-home · iOS 26 (HIG + Liquid Glass)', 'css': 'css/variant-hig.css',
                    'pre': "document.documentElement.classList.add('hig'); document.documentElement.style.setProperty('--aur-t', -(Date.now() / 1000 % 25200) + 's');"}}


def build(edition=None, variant=None):
    E = EDITIONS[edition] if edition else None
    V = VARIANTS[variant] if variant else None
    out = (ROOT / 'dist' / E['out']) if E else (ROOT / 'dist' / V['out']) if V else OUT
    title = E['title'] if E else V['title'] if V else 'Samo-home · Prototype'
    pre = (f"window.SAMO_EDITION = {{ id: {json.dumps(edition)}, v: {json.dumps(E.get('v', 1))}, types: {json.dumps(E['types'])}, seed: {E['seed']}{', scenarios: ' + E['scenarios'] if E.get('scenarios') else ''} }};") if E else ''
    if V: pre += V['pre']
    css = '\n'.join(inline_assets((ROOT / c).read_text(encoding='utf-8')) for c in CSS + ([V['css']] if V else []) + (E.get('css', []) if E else []))
    core_list = CORE[:CORE.index('js/store.js')] + (E.get('js', []) if E else []) + CORE[CORE.index('js/store.js'):]   # edition-only scripts load before the store (its seed uses them)
    swap = E.get('swap', {}) if E else {}   # an edition can replace a core script with its own fork (main file untouched)
    core_list = [swap.get(r, r) for r in core_list]
    page_map = dict(PAGES, **(E.get('pages', {}) if E else {}))   # …and replace or add pages
    core = '\n;\n'.join(f'/* ===== {r} ===== */\n' + js(r) for r in core_list)
    pages = ',\n'.join(f'{json.dumps(k)}: function () {{\n{js(v)}\n}}' for k, v in page_map.items())
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
{css}
</style>
</head>
<body>
<noscript>This prototype needs JavaScript.</noscript>
<script>
{ROUTER % json.dumps(list(page_map))}
</script>
<script>
{pre}
{core}
</script>
<script>
(() => {{
  const PAGE_SCRIPTS = {{
{pages}
  }};
  PAGE_SCRIPTS[window.__ROUTE.page]();
}})();
</script>
</body>
</html>
"""
    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding='utf-8')
    left = re.findall(r'(?<![\w/])assets/[\w\-/]+\.\w+', html)
    print(f'{out}  {out.stat().st_size / 1024:.0f} KB  (unresolved asset refs: {len(left)})')


HIG_HEAD = """<base href="../">
  <script>/* iOS 26 HIG version: same pages, same files (cached), one extra stylesheet; links stay inside hig/ */
    window.SAMO_PREFIX = 'hig/'; document.documentElement.classList.add('hig'); document.documentElement.style.setProperty('--aur-t', -(Date.now() / 1000 % 25200) + 's');
    document.addEventListener('click', function (e) { if (e.defaultPrevented) return; var a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target) return;
      var h = a.getAttribute('href'); if (/^[\\w-]+\\.html/.test(h)) { e.preventDefault(); location.href = 'hig/' + h; } });
  </script>"""


def build_hig_pages():
    """hig/*.html — the live, multi-file iOS 26 version (fast: cached CSS/JS, no 1.3 MB reload per page)."""
    out = ROOT / 'hig'; out.mkdir(exist_ok=True)
    for page in sorted(ROOT.glob('*.html')):
        html = re.sub(r'\?v=[0-9a-f]{8}"', '"', page.read_text(encoding='utf-8'))   # the root pages carry their own stamps
        if '<head>' not in html or 'css/components.css' not in html: continue
        html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  ' + HIG_HEAD, 1)
        html = html.replace('<link rel="stylesheet" href="css/components.css">', '<link rel="stylesheet" href="css/components.css">\n  <link rel="stylesheet" href="css/variant-hig.css">', 1)
        # cache-bust: Safari keeps old CSS/JS for the Pages max-age — every local file gets ?v=<content hash>
        def bust(m):
            f = ROOT / m.group(2)
            return m.group(1) + m.group(2) + ('?v=' + hashlib.md5(f.read_bytes()).hexdigest()[:8] if f.exists() else '') + m.group(3)
        html = re.sub(r'((?:href|src)=")((?:css|js)/[^"?]+\.(?:css|js))(")', bust, html)
        (out / page.name).write_text(html, encoding='utf-8')
    print(f'{out}/  {len(list(out.glob("*.html")))} pages')


def stamp_root_pages():
    """The live root pages (GitHub Pages) load css/js by plain path, so browsers kept old files after a push (user saw
    old layouts twice, 2026-12-09). Every local css/js link gets ?v=<content hash>: a changed file = a new URL."""
    n = 0
    for page in sorted(ROOT.glob('*.html')):
        html = page.read_text(encoding='utf-8')
        def bust(m):
            f = ROOT / m.group(2)
            return m.group(1) + m.group(2) + ('?v=' + hashlib.md5(f.read_bytes()).hexdigest()[:8] if f.exists() else '') + m.group(3)
        new = re.sub(r'((?:href|src)=")((?:css|js)/[^"?]+\.(?:css|js))(?:\?v=[0-9a-f]{8})?(")', bust, html)
        if new != html: page.write_text(new, encoding='utf-8'); n += 1
    print(f'stamped {n} root pages')


if __name__ == '__main__':
    import sys
    args = sys.argv[1:]
    stamp_root_pages()
    if '--edition' in args:
        build(args[args.index('--edition') + 1])
    elif '--variant' in args:
        build(variant=args[args.index('--variant') + 1])
        if args[args.index('--variant') + 1] == 'hig': build_hig_pages()
    else:
        build()
