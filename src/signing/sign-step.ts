import type { SignedStepResult, SigningConfig, StepForSigning } from '../internal/types.js';
import { resolveSigningNetwork } from './network-type.js';
import { signSponsoredStep } from './sign-sponsored-step.js';
import { stampStep } from './stamp.js';

export async function signStep(
  signing: SigningConfig,
  step: StepForSigning,
): Promise<SignedStepResult> {
  const network = resolveSigningNetwork(step.network);
  if (network.format !== 'solana') {
    return signSponsoredStep(signing, step, network);
  }

  const body = JSON.stringify({
    type: 'ACTIVITY_TYPE_SIGN_TRANSACTION_V2',
    timestampMs: String(Date.now()),
    organizationId: signing.enclaveId,
    parameters: {
      signWith: step.signWith,
      unsignedTransaction: step.unsignedTransaction,
      type: 'TRANSACTION_TYPE_SOLANA',
    },
  });
  return stampStep(signing, body);
}
