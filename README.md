# p2p-sync

Web-only prototype using **libp2p** to synchronize a JSON object between configured participants with deterministic conflict resolution.

## What it does

- Runs fully in the browser (no app backend in this repository)
- Uses libp2p pubsub to exchange ledger operations
- Keeps a replicated JSON object by replaying operations
- Resolves conflicts deterministically with ordering:
  1. Lamport clock
  2. Timestamp
  3. Author peer ID
  4. Operation ID

## Run

```bash
npm install
npm run dev
```

Open the app in multiple browser tabs/windows, configure peer multiaddrs/participants, then append JSON operations.

## Test

```bash
npm test
```
