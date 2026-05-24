import 'cross-fetch/dist/node-polyfill.js';
import { env } from './config/env.js';
import app from './app.js';

app.listen(env.port, () => {
  console.log(`TrophyRoad API running on port ${env.port} [${env.nodeEnv}]`);
});
