import * as functions from './index';

describe('index das Cloud Functions', () => {
  it('exporta exclusivamente a função HTTP api (regra de função única)', () => {
    expect(Object.keys(functions)).toEqual(['api']);
  });

  it('api é uma função HTTPS 2nd Gen em us-central1', () => {
    const endpoint = (
      functions.api as unknown as {
        __endpoint: { platform: string; httpsTrigger: unknown; region: string[] };
      }
    ).__endpoint;

    expect(endpoint.platform).toBe('gcfv2');
    expect(endpoint.httpsTrigger).toBeDefined();
    expect(endpoint.region).toEqual(['us-central1']);
  });
});
