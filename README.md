# RoShamBo

RoShamBo is a real-time multiplayer rock-paper-scissors game featuring five weapons, webcam gesture recognition, video chat, and social features.

<p align="center">
  <img src="assets/images/screenshot.png" alt="RoShamBo home page" />
</p>

## Features

- **Battle modes:** play against the computer, match with a random player, or challenge a friend.
- **Five weapons:** rock, paper, scissors, bird, and tree.
- **Gesture recognition:** use webcam hand gestures to choose a weapon.
- **Real-time multiplayer:** Socket.IO powers matchmaking, game events, and chat.
- **Video battles:** PeerJS and WebRTC provide peer-to-peer video.
- **Social features:** profiles, experience points, friend requests, private messages, notifications, and a discussion forum.

### Weapon rules

- Rock beats scissors and bird.
- Paper beats rock and tree.
- Scissors beats paper and bird.
- Tree beats scissors and rock.
- Bird beats tree and paper.

<p align="center">
  <img src="assets/images/weaponsystem.png" alt="The five-weapon battle system" />
</p>

<p align="center">
  <img src="assets/images/instructions.gif" alt="Hand gestures used to select each weapon" />
</p>

## Technology

- **Frontend:** React 18, Material UI, React Router, Axios
- **Backend:** Node.js, Express, Socket.IO
- **Database:** PostgreSQL
- **Object storage:** AWS SDK for S3-compatible storage
- **Authentication:** JSON Web Tokens and bcrypt
- **Video and gesture recognition:** PeerJS, WebRTC, TensorFlow.js Handpose, and Fingerpose

## Getting started

### Requirements

- Node.js 22 or later
- npm
- PostgreSQL
- An S3-compatible object storage service for profile images

### Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/ThomasFoydel/RoShamBo.git
cd RoShamBo
npm install
npm install --prefix client
```

### Environment configuration

Create a `.env` file in the project root:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:3000

AWS_ENDPOINT_URL_S3=https://your-s3-compatible-endpoint
AWS_REGION=your-region
AWS_ACCESS_KEY_ID=your-access-key
AWS_SECRET_ACCESS_KEY=your-secret-key

PORT=8000
NODE_ENV=development
```

- `DATABASE_URL`: PostgreSQL connection string.
- `SECRET`: secret used to sign and verify authentication tokens.
- `CLIENT_URL`: frontend origin allowed by the backend CORS configuration.
- `AWS_ENDPOINT_URL_S3`: S3-compatible storage endpoint.
- `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`: storage credentials and region.
- `PORT`: backend port; defaults to `8000`.
- `NODE_ENV`: runtime environment.

Create an S3-compatible bucket named `roshambo`; this bucket name is configured in `storage/index.js`.

To override the frontend API URL, set `REACT_APP_API_URL` in the frontend environment, such as `client/.env.local`. The development default is `http://127.0.0.1:8000`; production uses the same origin by default.

### Database setup

Apply the schema to your PostgreSQL database:

```bash
psql "$DATABASE_URL" -f db/schema.sql
```

This creates the tables and indexes for users, posts, comments, friendships, messages, and random battles.

### Run locally

Start the backend and frontend together:

```bash
npm run dev
```

The backend listens on port `8000` and the React development server on port `3000`.

To run the processes separately, use `npm start` for the backend and `npm run client` for the frontend.

## Tests and quality checks

```bash
npm test
```

Run backend tests only:

```bash
npm run test:backend
```

Run frontend tests only:

```bash
npm --prefix client test -- --watchAll=false --runInBand
```

Create a production frontend build:

```bash
npm --prefix client run build
```

Check formatting:

```bash
npm run format:check
```

## Project structure

```text
.
├── client/                 # React frontend
│   └── src/
│       ├── components/     # Shared UI components
│       ├── context/        # Application state
│       ├── customHooks/    # Shared React hooks
│       ├── pages/          # Application pages and page components
│       └── utils/          # Frontend utilities
├── db/
│   ├── API/                # PostgreSQL data-access modules
│   ├── index.js            # PostgreSQL connection pool
│   └── schema.sql          # Database schema
├── middleware/             # Express middleware
├── routes/                 # HTTP API routes
├── socket/
│   └── handlers/           # Socket.IO event handlers
├── storage/                # S3-compatible image storage
├── test/                   # Backend tests
└── index.js                # Backend entry point
```
