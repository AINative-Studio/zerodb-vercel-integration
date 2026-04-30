import {
  exchangeVercelCode,
  provisionZeroDBProject,
  injectEnvVars,
  listVercelProjects,
} from './integration';

const mockFetch = jest.fn();
global.fetch = mockFetch;

const config = {
  vercelClientId: 'vc_test_id',
  vercelClientSecret: 'vc_test_secret',
  zerodbApiKey: 'zdb_admin_key',
  zerodbBaseUrl: 'https://api.ainative.studio',
  callbackUrl: 'https://example.com/api/integration/callback',
};

function mockOk(body: unknown) {
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response);
}

function mockError(status: number, msg: string) {
  return Promise.resolve({
    ok: false,
    status,
    json: () => Promise.resolve({ detail: msg }),
    text: () => Promise.resolve(msg),
  } as Response);
}

beforeEach(() => mockFetch.mockReset());

describe('exchangeVercelCode', () => {
  it('POSTs to Vercel OAuth endpoint and returns token', async () => {
    mockFetch.mockReturnValueOnce(
      mockOk({ access_token: 'tok_123', token_type: 'bearer', user_id: 'u1' })
    );
    const token = await exchangeVercelCode('code_abc', config);
    expect(token.access_token).toBe('tok_123');

    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toContain('oauth/access_token');
    expect(opts.method).toBe('POST');
    expect(opts.body.toString()).toContain('code=code_abc');
  });

  it('throws on non-ok response', async () => {
    mockFetch.mockReturnValueOnce(mockError(400, 'invalid_code'));
    await expect(exchangeVercelCode('bad_code', config)).rejects.toThrow('Vercel OAuth error');
  });
});

describe('provisionZeroDBProject', () => {
  it('creates project and returns credentials', async () => {
    mockFetch.mockReturnValueOnce(
      mockOk({ project_id: 'proj-42', api_key: 'zdb_proj_key' })
    );
    const project = await provisionZeroDBProject('user-1', 'my-app', config);
    expect(project.projectId).toBe('proj-42');
    expect(project.apiKey).toBe('zdb_proj_key');
    expect(project.baseUrl).toBe(config.zerodbBaseUrl);

    const [, opts] = mockFetch.mock.calls[0];
    const body = JSON.parse(opts.body);
    expect(body.source).toBe('vercel-integration');
    expect(body.owner_id).toBe('user-1');
  });

  it('throws on provisioning error', async () => {
    mockFetch.mockReturnValueOnce(mockError(500, 'internal error'));
    await expect(provisionZeroDBProject('u', 'app', config)).rejects.toThrow('ZeroDB provisioning error');
  });
});

describe('injectEnvVars', () => {
  it('POSTs env vars to Vercel project', async () => {
    mockFetch.mockReturnValueOnce(mockOk({ created: 3 }));
    await injectEnvVars('tok_123', 'proj_vercel_id', undefined, {
      projectId: 'p1',
      apiKey: 'key',
      baseUrl: 'https://api.ainative.studio',
    });

    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toContain('proj_vercel_id/env');
    expect(url).not.toContain('teamId');
    const body = JSON.parse(opts.body);
    expect(body).toHaveLength(3);
    expect(body[0].key).toBe('ZERODB_API_KEY');
    expect(body[0].type).toBe('encrypted');
  });

  it('includes teamId param when provided', async () => {
    mockFetch.mockReturnValueOnce(mockOk({}));
    await injectEnvVars('tok', 'proj', 'team_123', {
      projectId: 'p', apiKey: 'k', baseUrl: 'https://api.ainative.studio',
    });
    const [url] = mockFetch.mock.calls[0];
    expect(url).toContain('teamId=team_123');
  });

  it('throws on failure', async () => {
    mockFetch.mockReturnValueOnce(mockError(403, 'forbidden'));
    await expect(
      injectEnvVars('tok', 'proj', undefined, { projectId: 'p', apiKey: 'k', baseUrl: 'u' })
    ).rejects.toThrow('Failed to inject env vars');
  });
});

describe('listVercelProjects', () => {
  it('returns projects array', async () => {
    mockFetch.mockReturnValueOnce(
      mockOk({ projects: [{ id: 'p1', name: 'my-site', accountId: 'acc1' }] })
    );
    const projects = await listVercelProjects('tok');
    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe('my-site');
  });
});
