import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class SaveToDrivesApi implements ICredentialType {
	name = 'saveToDrivesApi';

	displayName = 'SaveToDrives API';

	icon: Icon = {
		light: 'file:../nodes/SaveToDrives/savetodrives.svg',
		dark: 'file:../nodes/SaveToDrives/savetodrives.dark.svg',
	};

	documentationUrl = 'https://github.com/samundrak/n8n-nodes-savetodrives#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Create one in SaveToDrives under Profile, API keys',
		},
		{
			displayName: 'API URL',
			name: 'apiUrl',
			type: 'string',
			default: 'https://api.savetodrives.com',
			description: 'Leave as it is unless SaveToDrives support gave you another address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.apiUrl}}',
			url: '/api/v1/connections',
		},
	};
}
