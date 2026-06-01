import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

// Register TypeScript loader
register('tsx/esm');

// Load and run the app
import('./src/index.ts').catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
