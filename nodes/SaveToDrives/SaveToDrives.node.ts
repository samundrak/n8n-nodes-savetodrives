import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	apiRequest,
	describeTransfer,
	driveOptions,
	getDrives,
	waitForTransfers,
} from './GenericFunctions';

const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const SENDING = ['copy', 'saveFromUrl', 'upload'];

const operations: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Drive', value: 'drive' },
			{ name: 'File', value: 'file' },
			{ name: 'Transfer', value: 'transfer' },
		],
		default: 'file',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['drive'] } },
		options: [{ name: 'Get Many', value: 'getAll', action: 'Get many drives' }],
		default: 'getAll',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['file'] } },
		options: [
			{
				name: 'Copy',
				value: 'copy',
				action: 'Copy a file between drives',
				description: 'Copy a file from one drive to another',
			},
			{ name: 'Get Many', value: 'getAll', action: 'Get many files' },
			{
				name: 'Save From URL',
				value: 'saveFromUrl',
				action: 'Save a file from a URL',
				description: 'Our servers fetch the link, so the file never passes through n8n',
			},
			{
				name: 'Upload',
				value: 'upload',
				action: 'Upload a file',
				description: 'Send a file from this workflow to your drives',
			},
		],
		default: 'saveFromUrl',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['transfer'] } },
		options: [{ name: 'Get', value: 'get', action: 'Get a transfer' }],
		default: 'get',
	},
];

const fields: INodeProperties[] = [
	{
		displayName: 'URL',
		name: 'url',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://example.com/video.mp4',
		description: 'A direct link to the file. It must be reachable from the internet.',
		displayOptions: show('file', ['saveFromUrl']),
	},
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the input field containing the file to upload',
		displayOptions: show('file', ['upload']),
	},
	{
		displayName: 'From Drive Name or ID',
		name: 'fromDriveId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCopySources' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: show('file', ['copy']),
	},
	{
		displayName: 'File ID',
		name: 'fileId',
		type: 'string',
		required: true,
		default: '',
		description: 'As returned by File: Get Many',
		displayOptions: show('file', ['copy']),
	},
	{
		displayName: 'File Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'video.mp4',
		displayOptions: show('file', ['copy']),
	},
	{
		displayName: 'To Drive Names or IDs',
		name: 'driveIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getDestinations' },
		required: true,
		default: [],
		description:
			'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: show('file', SENDING),
	},
	{
		displayName: 'Wait for Completion',
		name: 'wait',
		type: 'boolean',
		default: true,
		description:
			'Whether to wait until the file has arrived. A failed transfer then stops the workflow.',
		displayOptions: show('file', SENDING),
	},
	{
		displayName: 'Wait Up To (Seconds)',
		name: 'timeout',
		type: 'number',
		typeOptions: { minValue: 10, maxValue: 3600 },
		default: 300,
		description: 'A transfer still running after this carries on and is returned as running',
		displayOptions: { show: { resource: ['file'], operation: SENDING, wait: [true] } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: show('file', ['saveFromUrl', 'upload']),
		options: [
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				description: 'The name to save under. Leave empty to keep the original name.',
			},
		],
	},
	{
		displayName: 'Drive Name or ID',
		name: 'driveId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getBrowsable' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: show('file', ['getAll']),
	},
	{
		displayName: 'Folder ID',
		name: 'folderId',
		type: 'string',
		default: '',
		description:
			'Leave empty for the top folder. Google Drive has no folders here: it lists the files SaveToDrives can see.',
		displayOptions: show('file', ['getAll']),
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { operation: ['getAll'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { operation: ['getAll'], returnAll: [false] } },
	},
	{
		displayName: 'Transfer ID',
		name: 'transferId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('transfer', ['get']),
	},
];

/** Queues one item's transfers and returns their records. */
async function send(this: IExecuteFunctions, operation: string, i: number) {
	const connections = this.getNodeParameter('driveIds', i) as string[];
	if (!connections.length) {
		throw new NodeOperationError(this.getNode(), 'Choose at least one drive to save to', {
			itemIndex: i,
		});
	}

	if (operation === 'copy') {
		const { data } = await apiRequest.call(this, 'POST', '/cloud-service/transfer', {
			items: [
				{
					source: {
						connectionId: this.getNodeParameter('fromDriveId', i) as string,
						fileId: this.getNodeParameter('fileId', i) as string,
						name: this.getNodeParameter('name', i) as string,
					},
					destinations: connections.map((connectionId) => ({ connectionId })),
				},
			],
		});
		return data;
	}

	const { fileName } = this.getNodeParameter('options', i, {}) as { fileName?: string };

	if (operation === 'saveFromUrl') {
		const url = this.getNodeParameter('url', i) as string;
		const { data } = await apiRequest.call(this, 'POST', '/cloud-service/remote-upload', {
			tasks: [{ url, connections, ...(fileName && { name: fileName }) }],
		});
		return data;
	}

	const property = this.getNodeParameter('binaryPropertyName', i) as string;
	const binary = this.helpers.assertBinaryData(i, property);
	const body = await this.helpers.getBinaryDataBuffer(i, property);
	const name = fileName || binary.fileName || 'file';
	const mimeType = binary.mimeType || 'application/octet-stream';
	const { data: slot } = await apiRequest.call(this, 'POST', '/uploads/presign', {
		name,
		size: body.length,
		mimeType,
	});
	try {
		// Straight to storage. The address is signed, so the API key is not sent.
		await this.helpers.httpRequest({
			method: 'PUT',
			url: slot.url,
			headers: { 'Content-Type': mimeType, 'Content-Length': body.length },
			body,
		});
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: 'The file could not be sent to SaveToDrives',
			itemIndex: i,
		});
	}
	const { data } = await apiRequest.call(this, 'POST', `/uploads/${slot.uploadId}/commit`, {
		objectKey: slot.objectKey,
		connections,
		name,
	});
	return data;
}

async function run(this: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const resource = this.getNodeParameter('resource', i) as string;
	const operation = this.getNodeParameter('operation', i) as string;
	const limited = (rows: IDataObject[]) =>
		(this.getNodeParameter('returnAll', i) as boolean)
			? rows
			: rows.slice(0, this.getNodeParameter('limit', i) as number);

	if (resource === 'drive') {
		const drives = await getDrives.call(this);
		return limited(drives.map((drive) => ({ ...drive })));
	}

	if (resource === 'transfer') {
		const id = (this.getNodeParameter('transferId', i) as string).trim();
		const { data } = await apiRequest.call(
			this,
			'GET',
			`/processes/${encodeURIComponent(id)}`,
		);
		return [describeTransfer(data)];
	}

	if (operation === 'getAll') {
		const driveId = this.getNodeParameter('driveId', i) as string;
		const folderId = this.getNodeParameter('folderId', i) as string;
		const { data } = await apiRequest.call(
			this,
			'GET',
			`/connections/${encodeURIComponent(driveId)}/files`,
			undefined,
			folderId ? { folderId } : undefined,
		);
		return limited(
			(data as IDataObject[]).map((entry) => ({
				fileId: entry.id,
				name: entry.name,
				type: entry.format === 'folder' ? 'folder' : 'file',
				sizeBytes: entry.size ? Number(entry.size) : undefined,
				modified: entry.modifiedTime ?? undefined,
				driveId,
			})),
		);
	}

	let transfers = await send.call(this, operation, i);
	if (this.getNodeParameter('wait', i) as boolean) {
		const timeout = this.getNodeParameter('timeout', i) as number;
		transfers = await waitForTransfers.call(this, transfers, timeout, i);
	}
	return transfers.map(describeTransfer);
}

export class SaveToDrives implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SaveToDrives',
		name: 'saveToDrives',
		icon: { light: 'file:savetodrives.svg', dark: 'file:savetodrives.dark.svg' },
		group: ['output'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Save and copy files to Google Drive, Dropbox, Box, pCloud, S3, WebDAV and SFTP',
		defaults: {
			name: 'SaveToDrives',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'saveToDrivesApi', required: true }],
		properties: [...operations, ...fields],
	};

	methods = {
		loadOptions: {
			async getDestinations(this: ILoadOptionsFunctions) {
				return await driveOptions.call(this, 'canSave');
			},
			async getBrowsable(this: ILoadOptionsFunctions) {
				return await driveOptions.call(this, 'canList');
			},
			async getCopySources(this: ILoadOptionsFunctions) {
				return await driveOptions.call(this, 'canCopyFrom');
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const results: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const rows = await run.call(this, i);
				results.push(...rows.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) {
					if (error instanceof NodeApiError) {
						throw new NodeApiError(this.getNode(), error as unknown as JsonObject, {
							itemIndex: i,
						});
					}
					throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				}
				results.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}

		return [results];
	}
}
