import { TesserSigningError } from '../internal/errors.js';
import type { SignedStepResult, SigningConfig, StepForSigning } from '../internal/types.js';
import {
  decodeEip1559UnsignedTransaction,
  decodeTempoUnsignedTransaction,
} from './decode-unsigned-transaction.js';
import type { SponsoredNetwork } from './network-type.js';
import { stampStep } from './stamp.js';

export type StepForSponsoredSigning = Pick<StepForSigning, 'unsignedTransaction' | 'signWith'>;

export async function signSponsoredStep(
  signing: SigningConfig,
  step: StepForSponsoredSigning,
  network?: SponsoredNetwork,
): Promise<SignedStepResult> {
  const transaction = decodeSponsoredTransaction(step.unsignedTransaction, network);
  const body = JSON.stringify({
    type: 'ACTIVITY_TYPE_ETH_SEND_TRANSACTION_V2',
    timestampMs: String(Date.now()),
    organizationId: signing.enclaveId,
    parameters: {
      from: step.signWith,
      caip2: `eip155:${transaction.chainId}`,
      sponsor: true,
      calls: [transaction.call],
    },
  });
  return stampStep(signing, body);
}

function decodeSponsoredTransaction(unsignedTransaction: string, network?: SponsoredNetwork) {
  let decode = decodeEip1559UnsignedTransaction;
  if (network?.format === 'tempo') {
    decode = decodeTempoUnsignedTransaction;
  }
  const transaction = decode(unsignedTransaction);
  if (network && transaction.chainId !== network.chainId) {
    throw new TesserSigningError('Unsigned transaction chain ID does not match the step network');
  }
  return transaction;
}
