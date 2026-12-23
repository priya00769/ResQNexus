# 🚨 ResQ Nexus

### Connecting Emergencies to Action.

\<p align="center">   \<strong>An AI-Assisted Maritime Emergency Response & Disaster Coordination Platform\</strong> \</p>

ResQ Nexus is an intelligent emergency response and maritime disaster coordination platform developed using Google AI Studio. It is designed to connect survivors, fishermen, emergency responders, and rescue teams through a unified digital environment.

The application combines AI-powered voice assistance, emergency distress broadcasting, GPS tracking, real-time rescue coordination, marine weather intelligence, and offline communication capabilities to support emergency response operations, particularly in coastal and maritime environments.

---

## 🌊 About the Project

During maritime emergencies and natural disasters, survivors and rescue teams often face challenges such as communication failures, delayed distress reporting, limited location awareness, and difficulties coordinating rescue operations.

ResQ Nexus addresses these challenges by providing a centralized emergency coordination platform with two dedicated application interfaces:

- **Survivor Interface:** Enables people in distress to report emergencies, broadcast SOS signals, share their locations, and communicate essential emergency information.
- **Rescuer Interface:** Enables rescue teams to monitor distress signals, manage rescue missions, coordinate responders, and track emergency operations.

The platform also incorporates AI assistance, marine weather monitoring, multilingual support, and offline-first capabilities to improve emergency accessibility and situational awareness.

## ✨ Key Features

### 1. 🚨 Emergency SOS & Distress Broadcasting

- Create and broadcast emergency distress beacons.
- Share GPS coordinates and location information.
- Specify emergency severity and the number of people affected.
- Include vessel details and emergency medical information.
- Monitor distress beacon status and rescue progress.

### 2. 🧑‍🚒 Survivor & Rescuer Applications

- Dedicated interfaces for survivors and rescue personnel.
- Emergency mission monitoring and management.
- Responder registration and profile management.
- Mission acceptance and rescue status updates.
- Communication between survivors and rescue teams.

### 3. 🤖 AI-Powered Voice Assistant

- Gemini-powered AI voice assistance.
- Context-aware guidance for survivors and rescuers.
- Audio transcription for emergency communication.
- Multilingual assistance.
- Support for English, Telugu, Tamil, and Hindi.

### 4. 🗺️ GPS Tracking & Emergency Mapping

- Browser-based GPS location tracking.
- GPS breadcrumb and movement history.
- Interactive Google Maps integration.
- Nearby emergency station discovery.
- Offline satellite radar and coordinate visualization.
- Manual location input when automatic GPS is unavailable.

### 5. 🌦️ Marine Weather & Disaster Intelligence

- Live weather information using Open-Meteo.
- Marine wave and swell information.
- Weather radar visualization using RainViewer.
- Cyclone risk assessment.
- Tide and coastal boundary information.
- Drift estimation for vessels.
- Live disaster event information from USGS and NASA EONET.

### 6. 📡 Emergency Communication & Satellite Tools

- Satellite distress frame encoding.
- Satellite frame ingestion and processing.
- Emergency message exchange.
- SOS beacon communication.
- Browser-based peer-to-peer message broadcasting through the BroadcastChannel API.
- Online synchronization of relayed emergency packets.

### 7. 📍 Rescue Station & Resource Discovery

- Discover nearby hospitals and rescue stations.
- Search for emergency facilities by name.
- Geographical distance calculations.
- Emergency station registration.
- Rescue agency and responder management.

### 8. 📶 Offline-First Capabilities

- Offline GPS breadcrumb storage.
- Local emergency profile storage.
- Cached emergency application state.
- Offline action queue.
- Automatic synchronization when connectivity returns.
- Progressive Web App support.
- Battery-saving mode.

### 9. 🌐 Multilingual Accessibility

- English interface.
- Telugu translations.
- Tamil translations.
- Hindi translations.
- AI-assisted language translation.
- Voice-based emergency assistance.

### 10. 📚 Emergency Guidance & Safety

- Marine safety information.
- Emergency survival guidance.
- Animated instructional walkthroughs.
- Harbor and compass assistance.
- Emergency communication guidance.

---

## 🏗️ System Architecture

ResQ Nexus follows a client-server architecture consisting of a React-based frontend, an Express backend, AI services, external data providers, and local storage mechanisms.

```mermaid
flowchart TD
    A[ResQ Nexus Application] --> B[Survivor Interface]
    A --> C[Rescuer Interface]

    B --> D[Emergency SOS & GPS]
    C --> E[Rescue Mission Management]

    D --> F[React Frontend]
    E --> F

    F --> G[Express.js Backend]
    F --> H[Local Storage & IndexedDB]

    G --> I[Gemini AI Services]
    G --> J[WebSocket Communication]
    G --> K[Rescue Data Store]
    G --> L[External Data Providers]

    L --> M[Open-Meteo & RainViewer]
    L --> N[USGS & NASA EONET]
    L --> O[OpenStreetMap Services]

    F --> P[Google Maps Platform]
```

### Architecture Components

| Component       | Responsibility                                    |
| --------------- | ------------------------------------------------- |
| React Frontend  | User interfaces and application interactions      |
| Express Backend | API handling and emergency coordination logic     |
| Gemini AI       | Voice assistance, transcription and translation   |
| WebSocket       | Real-time application state communication         |
| Rescue Store    | Server-side emergency data persistence            |
| IndexedDB       | Local emergency profiles and GPS records          |
| LocalStorage    | Cached state and offline action queues            |
| External APIs   | Weather, disaster and geographical information    |
| PWA             | Installable application and offline asset caching |

---

## 🛠️ Technology Stack

| Category                | Technologies                     |
| ----------------------- | -------------------------------- |
| Development Platform    | Google AI Studio                 |
| Frontend                | React 19, TypeScript             |
| Styling                 | Tailwind CSS 4                   |
| Build Tool              | Vite 8                           |
| Backend                 | Node.js, Express.js              |
| AI Integration          | Google Gemini API                |
| Real-Time Communication | WebSocket                        |
| Mapping                 | Google Maps Platform             |
| Weather Data            | Open-Meteo, RainViewer           |
| Disaster Data           | USGS, NASA EONET                 |
| Geolocation Services    | OpenStreetMap, Nominatim, Photon |
| Local Storage           | IndexedDB, LocalStorage          |
| PWA                     | Vite PWA, Workbox                |
| Icons                   | Lucide React                     |
| Animations              | Motion                           |
| Package Manager         | Bun                              |
| Version Control         | Git, GitHub                      |

---

## 📂 Project Structure

```text
ResQNexus/
│
├── public/
│   ├── translations/
│   │   ├── hi.json
│   │   ├── ta.json
│   │   └── te.json
│   ├── icon.svg
│   └── PWA icons
│
├── src/
│   ├── assets/
│   │   └── images/
│   │
│   ├── components/
│   │   ├── AiVoiceAssistant.tsx
│   │   ├── SurvivorApp.tsx
│   │   ├── RescuerApp.tsx
│   │   ├── SosBeaconPanel.tsx
│   │   ├── RescueCommandPanel.tsx
│   │   ├── RescueGoogleMap.tsx
│   │   ├── SatelliteTerminal.tsx
│   │   ├── OfflineGpsPanel.tsx
│   │   ├── OfflineRadarMap.tsx
│   │   ├── MarineSafetyPanel.tsx
│   │   ├── WindyWeatherRadar.tsx
│   │   ├── DriftEstimatorPanel.tsx
│   │   ├── HarborCompassPanel.tsx
│   │   └── ...
│   │
│   ├── hooks/
│   │   ├── useMeshRelay.ts
│   │   ├── useOfflineGps.ts
│   │   ├── useOnlineStatus.ts
│   │   ├── usePWAInstall.ts
│   │   └── useRescueNetwork.ts
│   │
│   ├── lib/
│   │   ├── geoSat.ts
│   │   ├── i18n.ts
│   │   ├── indexedDb.ts
│   │   ├── offlineStorage.ts
│   │   ├── morseAudio.ts
│   │   └── weatherLayers.ts
│   │
│   ├── types/
│   │   └── rescue.ts
│   │
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
│
├── server/
│   ├── externalFeeds.ts
│   ├── gemini.ts
│   └── store.ts
│
├── data/
│   └── rescue-store.json
│
├── .env.example
├── index.html
├── metadata.json
├── package.json
├── bun.lock
├── tsconfig.json
├── vite.config.ts
└── server.ts
```

---

## ⚙️ Installation & Setup

### Prerequisites

Install the following tools before running the application:

- [Bun](https://bun.sh/) – JavaScript runtime and package manager.
- [Git](https://git-scm.com/) – Version control.
- [Google AI Studio](https://aistudio.google.com/) – Gemini API access.
- [Visual Studio Code](https://code.visualstudio.com/) – Recommended code editor.

### Step 1: Clone the Repository

```bash
git clone https://github.com/priya00769/ResQNexus.git
```

### Step 2: Navigate to the Project

```bash
cd ResQNexus
```

### Step 3: Install Dependencies

```bash
bun install
```

### Step 4: Configure Environment Variables

Create a `.env` file in the root directory using `.env.example` as a reference.

```env
GEMINI_API_KEY=YOUR_GEMINI_API_KEY

VITE_GOOGLE_MAPS_API_KEY=YOUR_GOOGLE_MAPS_API_KEY

PORT=3000
```

**API Configuration:**

- `GEMINI_API_KEY`: Required for Gemini-powered voice assistance, transcription and translation.
- `VITE_GOOGLE_MAPS_API_KEY`: Required for Google Maps functionality.
- `PORT`: Optional server port. Defaults to `3000`.

Keep your API keys private. Never commit your `.env` file to GitHub.

### Step 5: Start the Development Server

```bash
bun run dev
```

Open the application in your browser:

```text
http://localhost:3000
```

The development server runs the Express backend together with Vite's development middleware.

### Step 6: Build the Application

```bash
bun run build
```

### Step 7: Run the Production Server

After building the application, start the production server:

```bash
NODE_ENV=production bun server.ts
```

On Windows PowerShell:

```powershell
$env:NODE_ENV="production"
bun server.ts
```

---

## 🔌 External API Integrations

ResQ Nexus integrates external services to provide geographical, meteorological, disaster-related, and AI-assisted capabilities.

| Service                 | Purpose                                           |
| ----------------------- | ------------------------------------------------- |
| Google Gemini API       | AI voice assistant, transcription and translation |
| Google Maps Platform    | Interactive geographical maps                     |
| Open-Meteo              | Weather forecasts                                 |
| Open-Meteo Marine API   | Marine weather and wave information               |
| RainViewer              | Weather radar data                                |
| USGS                    | Earthquake information                            |
| NASA EONET              | Natural disaster event information                |
| OpenStreetMap Nominatim | Geocoding and nearby station discovery            |
| Photon                  | Geographical place search                         |

External services may have their own usage limits, availability requirements, and API policies.

---

## 📡 Offline Architecture

A major design consideration of ResQ Nexus is maintaining useful emergency functionality during unreliable network conditions.

The application implements:

- Browser-based GPS tracking and location history.
- Local storage of emergency profiles.
- IndexedDB-based persistence.
- Cached application state.
- Offline action queuing.
- Automatic synchronization when connectivity returns.
- Progressive Web App asset caching.
- Offline radar and coordinate visualization.

**Note:** Offline capabilities are feature-specific. Live AI assistance, external weather feeds, online maps, and server communication may require internet connectivity.

---

## 🎯 Project Objectives

- Develop an integrated maritime emergency response platform.
- Improve distress reporting and location sharing.
- Support coordination between survivors and rescue teams.
- Explore AI-powered multilingual emergency assistance.
- Improve access to marine weather and disaster information.
- Provide useful emergency capabilities during network interruptions.
- Demonstrate how AI and modern web technologies can support disaster response.

---

## 🔮 Future Enhancements

- Integration with official Coast Guard and disaster management systems.
- Verified responder authentication and authorization.
- Secure cloud-based database infrastructure.
- Real satellite communication hardware integration.
- Dedicated device-to-device mesh communication.
- Advanced AI-assisted emergency classification and prioritization.
- Integration with official government disaster alerts.
- Enhanced offline map downloads.
- Native Android application support.
- Improved emergency analytics and response optimization.

---

## ⚠️ Safety Disclaimer

ResQ Nexus is an experimental emergency coordination and situational-awareness platform developed as a technology project.

It is not an officially certified emergency response system. It does not replace government disaster management authorities, professional rescue services, or established emergency communication channels.

Users should contact the appropriate official emergency services whenever possible.

---

## 👩‍💻 Project Information

| Detail               | Information                                                    |
| -------------------- | -------------------------------------------------------------- |
| Project Name         | ResQ Nexus                                                     |
| Domain               | Artificial Intelligence & Disaster Management                  |
| Application Focus    | Maritime and Coastal Emergency Response                        |
| Development Platform | Google AI Studio                                               |
| Application Type     | AI-Assisted Progressive Web Application                        |
| Project Status       | Developed                                                      |
| Repository           | [GitHub – ResQ Nexus](https://github.com/priya00769/ResQNexus) |

---

## ❤️ Acknowledgements

- Google AI Studio for AI-assisted application development.
- Google Gemini for AI-powered capabilities.
- Open-source libraries and tools used in the application.
- Open-Meteo, RainViewer, USGS, NASA EONET and OpenStreetMap for external data services.

---

\<p align="center">
&#x20; \<strong>🚨 ResQ Nexus\</strong>
&#x20; \<br/>
&#x20; \<em>Connecting Emergencies to Action.\</em>
&#x20; \<br/>\<br/>
&#x20; Building a more connected approach to emergency response through AI and technology.
\</p>
