/**
 * zerodb-vercel-integration
 *
 * Vercel Marketplace Integration for ZeroDB.
 * Handles the OAuth flow, project provisioning, and environment variable injection.
 *
 * Flow:
 * 1. User clicks "Add ZeroDB" on Vercel marketplace
 * 2. Vercel redirects to /api/integration/install with a code
 * 3. We exchange the code for a Vercel access token
 * 4. We provision a ZeroDB project for the user
 * 5. We inject ZERODB_API_KEY + ZERODB_URL as Vercel env vars
 * 6. User is redirected back to Vercel dashboard — integration complete
 */

export interface VercelOAuthToken {
  access_token: string;
  token_type: string;
  team_id?: string;
  user_id: string;
}

export interface VercelProject {
  id: string;
  name: string;
  accountId: string;
}

export interface ZeroDBProject {
  projectId: string;
  apiKey: string;
  baseUrl: string;
}

export interface IntegrationConfig {
  vercelClientId: string;
  vercelClientSecret: string;
  zerodbApiKey: string;
  zerodbBaseUrl: string;
  callbackUrl: string;
}

/**
 * Exchange Vercel OAuth code for access token.
 */
export async function exchangeVercelCode(
  code: string,
  config: IntegrationConfig
): Promise<VercelOAuthToken> {
  const res = await fetch('https://api.vercel.com/v2/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.vercelClientId,
      client_secret: config.vercelClientSecret,
      redirect_uri: config.callbackUrl,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Vercel OAuth error: ${text}`);
  }

  // res.json() is typed `unknown` under TS 5 / @types/node 20, so the
  // declared return type needs an explicit assertion. Refs #2
  return res.json() as Promise<VercelOAuthToken>;
}

/**
 * Provision a new ZeroDB project for the user.
 * Returns the project credentials to inject as env vars.
 */
export async function provisionZeroDBProject(
  userId: string,
  projectName: string,
  config: IntegrationConfig
): Promise<ZeroDBProject> {
  const res = await fetch(`${config.zerodbBaseUrl}/api/v1/admin/projects`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.zerodbApiKey}`,
    },
    body: JSON.stringify({
      name: projectName,
      owner_id: userId,
      source: 'vercel-integration',
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ZeroDB provisioning error: ${text}`);
  }

  // Shape of the provisioning response, named locally because the API
  // returns snake_case while ZeroDBProject is camelCase. Refs #2
  const data = (await res.json()) as { project_id: string; api_key: string };
  return {
    projectId: data.project_id,
    apiKey: data.api_key,
    baseUrl: config.zerodbBaseUrl,
  };
}

/**
 * Inject ZeroDB environment variables into a Vercel project.
 */
export async function injectEnvVars(
  vercelToken: string,
  vercelProjectId: string,
  teamId: string | undefined,
  zerodbProject: ZeroDBProject
): Promise<void> {
  const envVars = [
    { key: 'ZERODB_API_KEY', value: zerodbProject.apiKey, type: 'encrypted', target: ['production', 'preview', 'development'] },
    { key: 'ZERODB_URL', value: zerodbProject.baseUrl, type: 'plain', target: ['production', 'preview', 'development'] },
    { key: 'ZERODB_PROJECT_ID', value: zerodbProject.projectId, type: 'plain', target: ['production', 'preview', 'development'] },
  ];

  const teamParam = teamId ? `?teamId=${teamId}` : '';
  const res = await fetch(
    `https://api.vercel.com/v10/projects/${vercelProjectId}/env${teamParam}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vercelToken}`,
      },
      body: JSON.stringify(envVars),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to inject env vars: ${text}`);
  }
}

/**
 * List Vercel projects for a user/team.
 */
export async function listVercelProjects(
  token: string,
  teamId?: string
): Promise<VercelProject[]> {
  const params = teamId ? `?teamId=${teamId}` : '';
  const res = await fetch(`https://api.vercel.com/v9/projects${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw new Error(`Failed to list Vercel projects: ${res.statusText}`);
  }

  const data = (await res.json()) as { projects?: VercelProject[] };
  return data.projects ?? [];
}
