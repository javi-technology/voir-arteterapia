import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { createApp } from './app';

setGlobalOptions({ region: 'us-central1' });

/** Única função HTTP do backend: todas as rotas ficam no app Express. */
export const api = onRequest(createApp());
