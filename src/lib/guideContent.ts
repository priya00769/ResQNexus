export type GuideRole = 'survivor' | 'rescuer';

export interface GuideChapter {
  title: string;
  caption: string;
  durationSec: number;
  scene:
    | 'surv_sos_open'
    | 'surv_sos_gps'
    | 'surv_sos_send'
    | 'surv_sos_notify'
    | 'surv_off_no_net'
    | 'surv_off_form'
    | 'surv_off_save'
    | 'surv_off_send'
    | 'surv_wx_layers'
    | 'surv_wx_wind'
    | 'surv_wx_cache'
    | 'surv_wx_stations'
    | 'res_start_unit'
    | 'res_start_duty'
    | 'res_start_inbox'
    | 'res_start_accept'
    | 'res_det_info'
    | 'res_det_dist'
    | 'res_det_chat'
    | 'res_det_safe'
    | 'res_map_ring'
    | 'res_map_expand'
    | 'res_map_dir'
    | 'res_map_offline';
}

export interface GuideVideo {
  id: string;
  role: GuideRole;
  title: string;
  shortDesc: string;
  totalLabel: string;
  accent: string;
  chapters: GuideChapter[];
}

export interface FaqItem {
  id: string;
  role: 'all' | GuideRole;
  category: string;
  question: string;
  answer: string;
}

export interface GlossaryItem {
  role: 'all' | GuideRole;
  name: string;
  meaning: string;
}

export const GUIDE_VIDEOS: GuideVideo[] = [
  {
    id: 'surv-sos',
    role: 'survivor',
    title: 'Send a Boat SOS at Sea in 3 Taps',
    shortDesc: 'Send your boat’s exact GPS position to Coast Guard, harbors, hospitals, and rescue boats.',
    totalLabel: '0:24',
    accent: '#dc2626',
    chapters: [
      {
        title: '1. Open Get Help',
        caption: 'Open ResQnexus Survivor and stay on "Get Help" with "Boat / At Sea" already picked.',
        durationSec: 6,
        scene: 'surv_sos_open',
      },
      {
        title: '2. Lock GPS Offshore',
        caption: 'Tap "Lock My Location". Your phone gets GPS directly from satellites—even far from shore.',
        durationSec: 6,
        scene: 'surv_sos_gps',
      },
      {
        title: '3. Tap Send SOS',
        caption: 'Enter boat name, crew count, and color (blue hull, trawler), then tap the red SOS button.',
        durationSec: 6,
        scene: 'surv_sos_send',
      },
      {
        title: '4. Rescue Boats Alerted',
        caption: 'Nearby Coast Guard, fishing harbors, hospitals, police, and fire stations get your location.',
        durationSec: 6,
        scene: 'surv_sos_notify',
      },
    ],
  },
  {
    id: 'surv-offline',
    role: 'survivor',
    title: 'Engine Failed Far From Shore? Report Offline',
    shortDesc: 'Save a boat drift, leak, or injury report without cell signal—auto-sends when linked.',
    totalLabel: '0:24',
    accent: '#d97706',
    chapters: [
      {
        title: '1. No Mobile Signal at Sea?',
        caption: 'Cell towers fade offshore, but ResQnexus keeps working with GPS and saved tools.',
        durationSec: 6,
        scene: 'surv_off_no_net',
      },
      {
        title: '2. Write Boat Problem',
        caption: 'Pick "Engine Failure / Boat Adrift", add crew count, fuel left, and boat color.',
        durationSec: 6,
        scene: 'surv_off_form',
      },
      {
        title: '3. Packed With GPS',
        caption: 'Your report is saved safely in a tiny 16-byte message with your exact sea coordinates.',
        durationSec: 6,
        scene: 'surv_off_save',
      },
      {
        title: '4. Sends Automatically',
        caption: 'When signal or satellite relay connects, marine rescuers receive your report right away.',
        durationSec: 6,
        scene: 'surv_off_send',
      },
    ],
  },
  {
    id: 'surv-weather',
    role: 'survivor',
    title: 'Check Waves & Wind Before Leaving Harbor',
    shortDesc: 'Read Go/Stay-Ashore sea warnings, wind in knots, waves, and save forecasts offline.',
    totalLabel: '0:24',
    accent: '#0284c7',
    chapters: [
      {
        title: '1. Check Sea Departure',
        caption: 'Open "Weather" at the harbor to see Safe, Caution, or Stay Ashore before you sail.',
        durationSec: 6,
        scene: 'surv_wx_layers',
      },
      {
        title: '2. Check Knots & Swell',
        caption: 'Switch between Wind, Rain, Thunder, and Cyclone layers to spot storms moving toward you.',
        durationSec: 6,
        scene: 'surv_wx_wind',
      },
      {
        title: '3. Save for Sea Trip',
        caption: 'Tap "Save for Offline Sea Trip" so your 48-hour & 7-day sea forecast stays on your phone.',
        durationSec: 6,
        scene: 'surv_wx_cache',
      },
      {
        title: '4. Nearest Harbor & Aid',
        caption: 'Check "Map" anytime for bearing and distance to the closest harbor, hospital, and fire station.',
        durationSec: 6,
        scene: 'surv_wx_stations',
      },
    ],
  },
  {
    id: 'res-start',
    role: 'rescuer',
    title: 'Check In Patrol Boat & Accept Sea Rescue',
    shortDesc: 'Register your rescue vessel or helicopter, go On Duty, and accept boat distress calls.',
    totalLabel: '0:24',
    accent: '#0284c7',
    chapters: [
      {
        title: '1. Add Rescue Vessel',
        caption: 'Enter your vessel name (e.g. CG-PATROL-1), agency, and type (boat, chopper, co-op crew).',
        durationSec: 6,
        scene: 'res_start_unit',
      },
      {
        title: '2. Turn On Duty',
        caption: 'Switch the green "ON DUTY" button on so you can accept distressed fishermen & boats.',
        durationSec: 6,
        scene: 'res_start_duty',
      },
      {
        title: '3. Check Live Boat Calls',
        caption: 'Every real offshore SOS and boat report appears live inside your "Requests" tab.',
        durationSec: 6,
        scene: 'res_start_inbox',
      },
      {
        title: '4. Tap Accept Rescue',
        caption: 'Tap "Accept Rescue" so the fishermen see immediately that your boat is heading out.',
        durationSec: 6,
        scene: 'res_start_accept',
      },
    ],
  },
  {
    id: 'res-details',
    role: 'rescuer',
    title: 'Read Boat Details, Bearing & Guide Crew',
    shortDesc: 'Check hull color, crew count, nautical miles, send arrival time, and mark crew safe.',
    totalLabel: '0:24',
    accent: '#059669',
    chapters: [
      {
        title: '1. Read Boat & Crew Info',
        caption: 'Check boat registration, color, crew count, injuries, and medical notes before launching.',
        durationSec: 6,
        scene: 'res_det_info',
      },
      {
        title: '2. Read Nautical Miles',
        caption: 'Each boat alert displays exact distance in nautical miles (nm) and compass bearing (°).',
        durationSec: 6,
        scene: 'res_det_dist',
      },
      {
        title: '3. Message the Captain',
        caption: 'Send your ETA and VHF Ch. 16 call instructions right inside the active mission card.',
        durationSec: 6,
        scene: 'res_det_chat',
      },
      {
        title: '4. Mark Everyone Safe',
        caption: 'Once fishermen are safely aboard or back at harbor, tap "Mark Everyone Safe".',
        durationSec: 6,
        scene: 'res_det_safe',
      },
    ],
  },
  {
    id: 'res-stations',
    role: 'rescuer',
    title: 'Locate Nearest Harbors, Hospitals & Fire Units',
    shortDesc: 'Expand coastal search up to 100 km automatically and navigate offline with Sea Radar.',
    totalLabel: '0:24',
    accent: '#4f46e5',
    chapters: [
      {
        title: '1. Open the Map Tab',
        caption: 'View boats, distress beacons, harbors, hospitals, police, and fire units together.',
        durationSec: 6,
        scene: 'res_map_ring',
      },
      {
        title: '2. Wide 100 km Fallback',
        caption: 'Offshore or in remote coasts, search widens automatically up to 100 km to find real stations.',
        durationSec: 6,
        scene: 'res_map_expand',
      },
      {
        title: '3. Launch Directions',
        caption: 'Tap "Directions" on any coastal hospital, police, or fire station for routing.',
        durationSec: 6,
        scene: 'res_map_dir',
      },
      {
        title: '4. Offline Sea Radar',
        caption: 'Even with zero internet, Offline Radar plots every saved boat pin and compass ring.',
        durationSec: 6,
        scene: 'res_map_offline',
      },
    ],
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-offshore-signal',
    role: 'all',
    category: 'At Sea & Offline',
    question: 'Can fishermen use this 10–20 km offshore with zero mobile signal?',
    answer:
      'Yes for positioning, planning, and queuing alerts. Your phone’s GPS talks directly to satellites over open ocean with no cell tower needed, so you can track boat position, check nearest harbor bearing & distance, view saved wave/wind forecasts, use the Acoustic/Strobe SOS beacon at night, and queue offline boat SOS reports that transmit automatically when signal or satellite relay connects.',
  },
  {
    id: 'faq-before-sailing',
    role: 'survivor',
    category: 'Weather & Waves',
    question: 'What should I check before taking my boat out to sea?',
    answer:
      'Open the "Weather" tab while still at the harbor with internet. Check the Fisherman Sea Departure Check (Safe / Caution / Stay Ashore), look at wind gusts in knots and wave height in meters, tap "Save for Offline Sea Trip", and tick the Pre-Departure Safety Checklist (lifejackets, charged phone, VHF Ch. 16, water, and family informed).',
  },
  {
    id: 'faq-night-sos',
    role: 'survivor',
    category: 'Sending Help',
    question: 'How do rescuers spot my boat at night or in heavy fog?',
    answer:
      'Include your exact boat color and hull type in the SOS alert, keep your GPS tracking active so drift breadcrumbs update, and tap "Acoustic SOS Beacon" to trigger a high-contrast flashing screen strobe and maritime Morse (... --- ...) sound tone. On VHF marine radio, always call MAYDAY on Channel 16 (156.8 MHz).',
  },
  {
    id: 'faq-offline',
    role: 'all',
    category: 'At Sea & Offline',
    question: 'Does ResQnexus work when there is no internet or mobile signal?',
    answer:
      'Yes for core safety features. Your phone’s GPS works directly from satellites without internet, so you can track your boat location, view the Offline Radar map, save emergency complaints/SOS messages safely on your phone, and review your last saved sea weather forecast. Once internet or a satellite uplink reconnects, saved reports are sent automatically.',
  },
  {
    id: 'faq-weather-offline',
    role: 'all',
    category: 'Weather',
    question: 'Can I check live weather completely offline?',
    answer:
      'Brand-new live weather updates and live satellite radar tiles always need an internet connection (or a dedicated satellite receiver). However, the moment you open the Weather tab online, ResQnexus automatically saves that 25-point regional map, all 14 color layers, wind particles, and the 48-hour and 7-day forecast on your phone so you can still view it offline.',
  },
  {
    id: 'faq-gps',
    role: 'all',
    category: 'Location & Maps',
    question: 'Why does the app ask for my location (GPS)?',
    answer:
      'Your location lets the app show the closest hospitals, police stations, and fire stations, attach accurate coordinates when you ask for help, and show local weather around you. You can also search any city or enter a place manually on the Map and Weather pages.',
  },
  {
    id: 'faq-two-apps',
    role: 'all',
    category: 'Getting Started',
    question: 'Why are Survivor and Rescuer two separate apps?',
    answer:
      'Just like a food-ordering app separates customers from delivery riders, keeping ResQnexus Survivor and ResQnexus Rescuer separate makes each screen calmer, simpler, and faster. People in danger only see help buttons; rescue teams only see incoming requests and navigation tools.',
  },
  {
    id: 'faq-switch',
    role: 'all',
    category: 'Getting Started',
    question: 'How do I switch between Survivor and Rescuer?',
    answer:
      'Tap the "Switch App" button at the top of either screen to return to the opening screen and pick the other app anytime.',
  },
  {
    id: 'faq-real-records',
    role: 'all',
    category: 'Trust & Data',
    question: 'Are the emergency complaints and SOS alerts real or fake sample data?',
    answer:
      'ResQnexus does not show fake pre-made emergency records. Every alert and complaint in the inbox comes strictly from genuine submissions made in the app. If nobody has submitted a request yet, the inbox stays cleanly empty.',
  },
  {
    id: 'faq-who-receives',
    role: 'survivor',
    category: 'Sending Help',
    question: 'Who receives my SOS alert or complaint?',
    answer:
      'Your report is delivered immediately to the ResQnexus Rescuer app and routed to the nearest known hospitals, police stations, fire/rescue stations, and on-duty rescue units in your area.',
  },
  {
    id: 'faq-medical',
    role: 'survivor',
    category: 'Sending Help',
    question: 'How do I share my blood group or emergency contact?',
    answer:
      'Open the "Tools" tab, choose "Medical Info & Nearby", save your name, blood group, medical conditions, and family phone number once, and keep the checkbox ticked when sending a report so rescuers see it automatically.',
  },
  {
    id: 'faq-far-station',
    role: 'all',
    category: 'Location & Maps',
    question: 'Why did the Map show a fire station or hospital that is far away?',
    answer:
      'If a category (like a fire station) does not exist in your immediate town or is missing from OpenStreetMap, ResQnexus automatically expands its search radius up to 100 km so you always see the closest real option available—even if far. You can also search a locality or add a known missing station yourself.',
  },
  {
    id: 'faq-offline-test',
    role: 'all',
    category: 'Offline & Signal',
    question: 'What does the "Offline Test" button at the top do?',
    answer:
      'It lets you safely practice how the app behaves during a total internet blackout—queued offline reports, offline radar map, and cached weather—without turning off your real phone Wi-Fi or data. Tap "Exit Offline" anytime to reconnect.',
  },
  {
    id: 'faq-rescuer-accept',
    role: 'rescuer',
    category: 'Rescuer Actions',
    question: 'Why is the "Accept Rescue" button disabled?',
    answer:
      'Two quick steps unlock it: first tap "Add Team" at the top to check in your rescue unit, then make sure the green "ON DUTY" button is turned on. Also ensure you are connected online (not in Offline Test mode).',
  },
  {
    id: 'faq-rescuer-close',
    role: 'rescuer',
    category: 'Rescuer Actions',
    question: 'How do I finish a rescue once everyone is safe?',
    answer:
      'For a complaint, tap "Mark Rescued" on the card. For an active SOS mission, tap "Mark Everyone Safe" inside the Active Rescue Mission card at the top of the Requests tab.',
  },
  {
    id: 'faq-install',
    role: 'all',
    category: 'Phone & Privacy',
    question: 'Can I install ResQnexus on my phone like a regular app?',
    answer:
      'Yes. Tap "Install App" near the top of the screen (or use your browser menu → "Add to Home Screen") so ResQnexus opens full-screen and stays ready offline.',
  },
  {
    id: 'faq-privacy',
    role: 'all',
    category: 'Phone & Privacy',
    question: 'Is my personal information safe?',
    answer:
      'Yes. You choose what details to share when reporting an emergency, and medical/ICE details are stored locally on your device unless you attach them to a help request. You can view the full Privacy Policy under "Tools / Stations → Install & Privacy".',
  },
];

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  {
    role: 'survivor',
    name: 'Get Help',
    meaning: 'The main screen to send a fast SOS emergency alert or write a detailed report (works offline too).',
  },
  {
    role: 'rescuer',
    name: 'Requests',
    meaning: 'Your live inbox of real people asking for help, showing contact info, distance, and an Accept button.',
  },
  {
    role: 'all',
    name: 'Map',
    meaning: 'Satellite map and offline radar showing emergencies, rescuers, and your closest hospitals, police, and fire stations.',
  },
  {
    role: 'all',
    name: 'Weather',
    meaning: 'Interactive Windy-style storm map with 14 color layers (wind, rain, thunder, cyclone, heat, pressure) plus saved offline forecasts.',
  },
  {
    role: 'survivor',
    name: 'Tools',
    meaning: 'Extra offline helpers: compact satellite messages, GPS breadcrumbs, your blood group/contact card, and phone install guide.',
  },
  {
    role: 'rescuer',
    name: 'Stations',
    meaning: 'Nearby agency coordination, satellite message receiver, official USGS/NASA disaster alerts, and app install details.',
  },
  {
    role: 'all',
    name: 'Offline Test',
    meaning: 'A safe practice toggle that lets you preview how ResQnexus works when mobile signal and Wi-Fi disappear.',
  },
  {
    role: 'all',
    name: 'GPS Lock',
    meaning: 'Your phone’s built-in satellite position fix. It works without cellular data or Wi-Fi as long as you have a clear sky view.',
  },
];
