import { createECDH, generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LocalSigner,
  type SignedStepResult,
  type SupportedNetwork,
  TesserConfigError,
  TesserSigningError,
} from '../../src/index.js';
import fixtures from '../fixtures/sponsored-signing.json';

const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const privateKey = keys.privateKey.export({ format: 'jwk' });
const apiKey = createECDH('prime256v1');
apiKey.setPrivateKey(Buffer.from(privateKey.d as string, 'base64url'));

const signing = {
  publicKey: apiKey.getPublicKey('hex', 'compressed'),
  privateKey: apiKey.getPrivateKey('hex').padStart(64, '0'),
  enclaveId: 'org_test',
};
const signer = new LocalSigner({ signing });
const signWith = '0x34826A8579512E428f57A0B1d5a803A09324c53c';

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function verifiedBody(result: SignedStepResult) {
  const envelope = JSON.parse(Buffer.from(result.signature, 'base64').toString('utf-8'));
  expect(envelope).toEqual({
    body: result.metadata.body,
    stamp: result.metadata.stampHeaderValue,
  });
  expect(result.metadata.stampHeaderName).toBe('X-Stamp');
  const stamp = JSON.parse(Buffer.from(envelope.stamp, 'base64url').toString('utf-8'));
  expect(stamp.publicKey).toBe(signing.publicKey);
  expect(
    verify(
      'sha256',
      Buffer.from(envelope.body),
      keys.publicKey,
      Buffer.from(stamp.signature, 'hex'),
    ),
  ).toBe(true);
  return JSON.parse(envelope.body);
}

describe('LocalSigner.signStep', () => {
  it.each(fixtures.valid)('signs one sponsored call on $network', async (fixture) => {
    const result = await signer.signStep({
      network: fixture.network as SupportedNetwork,
      unsignedTransaction: fixture.unsignedTransaction,
      signWith,
    });
    expect(verifiedBody(result)).toEqual({
      type: 'ACTIVITY_TYPE_ETH_SEND_TRANSACTION_V2',
      timestampMs: '1700000000000',
      organizationId: signing.enclaveId,
      parameters: {
        from: signWith,
        caip2: fixture.caip2,
        sponsor: true,
        calls: [fixture.call],
      },
    });
  });

  it.each(fixtures.invalid)('rejects $description', async (fixture) => {
    await expect(
      signer.signStep({
        network: fixture.network as SupportedNetwork,
        unsignedTransaction: fixture.unsignedTransaction,
        signWith,
      }),
    ).rejects.toBeInstanceOf(TesserSigningError);
  });

  it('still signs the original Solana transaction', async () => {
    const step = {
      network: 'SOLANA',
      signWith: '11111111111111111111111111111111',
      unsignedTransaction: '0xdeadbeef',
    } as const;
    const result = await signer.signStep(step);
    expect(verifiedBody(result)).toEqual({
      type: 'ACTIVITY_TYPE_SIGN_TRANSACTION_V2',
      timestampMs: '1700000000000',
      organizationId: signing.enclaveId,
      parameters: {
        type: 'TRANSACTION_TYPE_SOLANA',
        signWith: step.signWith,
        unsignedTransaction: step.unsignedTransaction,
      },
    });
  });

  it.each(['STELLAR', 'NOPE', 'constructor'])('rejects unsupported network %s', async (network) => {
    await expect(
      signer.signStep({
        network: network as SupportedNetwork,
        unsignedTransaction: '0x02deadbeef',
        signWith,
      }),
    ).rejects.toBeInstanceOf(TesserConfigError);
  });
});
