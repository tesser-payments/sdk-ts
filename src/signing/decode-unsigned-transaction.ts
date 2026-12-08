import { TesserSigningError } from '../internal/errors.js';
import {
  type RlpItem,
  readRlpBytes,
  readRlpInteger,
  readRlpList,
  readTransactionFields,
} from './rlp.js';

type SponsoredTransaction = {
  chainId: bigint;
  call: { to: string; data: string; value?: string };
};

export function decodeEip1559UnsignedTransaction(
  unsignedTransaction: string,
): SponsoredTransaction {
  const fields = readTransactionFields({
    unsignedTransaction,
    prefix: '0x02',
    fieldCount: 9,
  });
  assertValidAccessList(fields[8]);
  return decodeTransactionCall({
    chainId: fields[0],
    to: fields[5],
    value: fields[6],
    data: fields[7],
  });
}

export function decodeTempoUnsignedTransaction(unsignedTransaction: string): SponsoredTransaction {
  const fields = readTransactionFields({
    unsignedTransaction,
    prefix: '0x76',
    fieldCount: 13,
  });
  const calls = fields[4];
  assertValidAccessList(fields[5]);
  assertSupportedTempoFields(fields);
  const [call] = readRlpList(calls, 1);
  const [to, value, data] = readRlpList(call, 3);
  return decodeTransactionCall({ chainId: fields[0], to, value, data });
}

function assertValidAccessList(accessList: RlpItem | undefined): void {
  for (const entry of readRlpList(accessList)) {
    const [address, storageKeys] = readRlpList(entry, 2);
    if (readRlpBytes(address).length !== 20) {
      throw new TesserSigningError('Expected a 20-byte access list address');
    }
    for (const key of readRlpList(storageKeys)) {
      if (readRlpBytes(key).length !== 32) {
        throw new TesserSigningError('Expected a 32-byte access list storage key');
      }
    }
  }
}

function assertSupportedTempoFields(fields: RlpItem[]): void {
  const validBefore = readRlpBytes(fields[8]);
  const validAfter = readRlpBytes(fields[9]);
  if (validBefore.length !== 0 || validAfter.length !== 0) {
    throw new TesserSigningError('Sponsored sends cannot preserve a Tempo validity window');
  }

  const feePayer = readRlpBytes(fields[11]);
  if (feePayer.length !== 0 && !(feePayer.length === 1 && feePayer[0] === 0)) {
    throw new TesserSigningError('Expected an unsigned Tempo fee payer');
  }
  const authorizations = fields[12];
  if (!authorizations?.isList || authorizations.payload.length !== 0) {
    throw new TesserSigningError('Expected an empty Tempo authorization list');
  }
}

function decodeTransactionCall(fields: {
  chainId: RlpItem | undefined;
  to: RlpItem | undefined;
  value: RlpItem | undefined;
  data: RlpItem | undefined;
}): SponsoredTransaction {
  const chainId = readRlpInteger(fields.chainId);
  const to = readRlpBytes(fields.to);
  if (to.length !== 20) {
    throw new TesserSigningError('Sponsored transactions require a 20-byte destination address');
  }
  const call: SponsoredTransaction['call'] = {
    to: `0x${to.toString('hex')}`,
    data: `0x${readRlpBytes(fields.data).toString('hex')}`,
  };
  const value = readRlpInteger(fields.value);
  if (value !== 0n) {
    call.value = value.toString();
  }
  return { chainId, call };
}
