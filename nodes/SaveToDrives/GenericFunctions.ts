import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions;

export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
) {
	const credentials = await this.getCredentials('saveToDrivesApi');
	const base = String(credentials.apiUrl).replace(/\/+$/, '');
	try {
		return await this.helpers.httpRequestWithAuthentication.call(this, 'saveToDrivesApi', {
			method,
			url: `${base}/api/v1${path}`,
			body,
			qs,
			json: true,
		});
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

interface Connection {
	connectionId: string;
	service_type: string;
	label?: string | null;
	isDisabled?: boolean;
	profile?: { email?: string } | null;
}

interface Provider {
	serviceType: string;
	label: string;
	capabilities: string[];
	publish: unknown;
}

export interface Drive {
	id: string;
	name: string;
	service: string;
	canSave: boolean;
	canList: boolean;
	canCopyFrom: boolean;
}

/** Always says which service it is: a label is often just the email address. */
function driveName(connection: Connection, service: string) {
	const email = connection.profile?.email;
	const label = connection.label;
	const own = label && label !== email && label !== service ? label : null;
	const name = own ? `${own} · ${service}` : service;
	return email && email !== own ? `${name} (${email})` : name;
}

export async function getDrives(this: Context): Promise<Drive[]> {
	const [connections, providers] = (await Promise.all([
		apiRequest.call(this, 'GET', '/connections'),
		apiRequest.call(this, 'GET', '/providers'),
	])) as [Connection[], Provider[]];
	const byType = new Map(providers.map((provider) => [provider.serviceType, provider]));

	return connections.flatMap((connection) => {
		const provider = byType.get(connection.service_type);
		if (!provider || connection.isDisabled) return [];
		const has = (capability: string) => provider.capabilities.includes(capability);
		// Google Drive can't be browsed by folder, but lists the files it can see.
		const canList = has('browse') || connection.service_type === 'GOOGLE_DRIVE';
		return [
			{
				id: connection.connectionId,
				name: driveName(connection, provider.label),
				service: provider.label,
				canSave: has('upload') && !provider.publish,
				canList,
				canCopyFrom: canList && has('download'),
			},
		];
	});
}

export async function driveOptions(
	this: ILoadOptionsFunctions,
	can: 'canSave' | 'canList' | 'canCopyFrom',
): Promise<INodePropertyOptions[]> {
	const drives = await getDrives.call(this);
	return drives
		.filter((drive) => drive[can])
		.map((drive) => ({ name: drive.name, value: drive.id }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

interface Transfer {
	uuid: string;
	status: string;
	message?: string;
	batchId?: string;
	connectionId?: string | null;
	bytes_used?: number;
	progress?: number;
	meta?: { name?: string; size?: number | null } | null;
}

/** A transfer as the workflow sees it. */
export function describeTransfer(transfer: Transfer): IDataObject {
	const status = transfer.status === 'STARTED' ? 'running' : transfer.status.toLowerCase();
	return {
		transferId: transfer.uuid,
		status,
		finished: transfer.status !== 'STARTED',
		fileName: transfer.meta?.name,
		sizeBytes: transfer.meta?.size ?? (transfer.bytes_used || undefined),
		driveId: transfer.connectionId ?? undefined,
		batchId: transfer.batchId ?? undefined,
		percent: transfer.progress,
		message: transfer.message || undefined,
	};
}

/**
 * Waits until the transfers end. One that is still going after the time limit
 * is returned as `running`, not treated as a failure: it carries on.
 */
export async function waitForTransfers(
	this: IExecuteFunctions,
	transfers: Transfer[],
	timeoutSeconds: number,
	itemIndex: number,
): Promise<Transfer[]> {
	const deadline = Date.now() + timeoutSeconds * 1000;
	const result = [...transfers];
	let pause = 2000;
	while (Date.now() < deadline && result.some((t) => t.status === 'STARTED')) {
		await sleep(Math.min(pause, Math.max(0, deadline - Date.now())));
		pause = Math.min(pause * 1.5, 15000);
		for (const [index, transfer] of result.entries()) {
			if (transfer.status !== 'STARTED') continue;
			const { data } = await apiRequest.call(this, 'GET', `/processes/${transfer.uuid}`);
			result[index] = data;
		}
	}
	const failed = result.filter((t) => t.status !== 'STARTED' && t.status !== 'COMPLETED');
	if (failed.length) {
		const reasons = failed.map((t) => t.message || t.status.toLowerCase());
		throw new NodeOperationError(this.getNode(), `Transfer failed: ${reasons.join('; ')}`, {
			itemIndex,
			description: `Transfer ID: ${failed.map((t) => t.uuid).join(', ')}`,
		});
	}
	return result;
}
