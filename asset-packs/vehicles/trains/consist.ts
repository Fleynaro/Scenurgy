import { ContractFault } from "@scenurgy/contracts";
import type {
  AssetOperation,
  ProviderControl,
  ProviderInput,
  ProviderResult,
  PreparedAsset,
  ProviderData,
  BuiltAsset,
} from "@scenurgy/asset-sdk";
import { planTrain, type TrainRequest, type Member } from "./formation";
/** One occurrence at its requested residency. The common identity frame
 * 'train' is shared, every other ID is scoped by the member index. */
export interface ResidentCar {
  readonly car: Member;
  readonly prepared: PreparedAsset;
  readonly built: BuiltAsset;
}
/** Stream an entire consist through a host-opened SDK operation.
 * @param provider - Already authorized by the caller's asset registry.
 * @param input - Same job fence, pins and dependency evidence for every member.
 * Its budget is per car. Consume lazily to avoid retaining entire near trains.
 * @param control - Host cancellation and parent telemetry context.
 * @param select - Optional demand function, e.g. distance from the observer.
 * @yields One checked result in train order. A failure stops enumeration.
 * The caller owns proposal rollback and publication. The generator itself
 * never writes a World, submits a worker job or hides a rejected car.
 */
export async function* buildConsist(
  provider: AssetOperation,
  input: ProviderInput<TrainRequest>,
  control: ProviderControl,
  select: (car: Member) => number = () => 0,
): AsyncGenerator<ProviderResult<ResidentCar>> {
  control.signal.throwIfAborted();
  // Capture the caller-owned description before the first asynchronous gap.
  const request = structuredClone(input);
  const cars = planTrain(request.params);
  for (const car of cars) {
    control.signal.throwIfAborted();
    const level = car.level ?? select(car);
    if (![0, 1, 2].includes(level))
      throw new ContractFault("InvalidRequirement", "/trains/level", "Invalid member LOD");
    const params: ProviderData = { ...request.params, member: car.index };
    const prepared = await provider.prepare({ ...request, params }, control);
    if (prepared.kind !== "Witness") {
      yield prepared;
      return;
    }
    const built = await provider.build(
      { prepared: prepared.value, level, budget: request.budget, token: request.token },
      control,
    );
    if (built.kind !== "Witness") {
      yield built;
      return;
    }
    yield { kind: "Witness", value: { car, prepared: prepared.value, built: built.value } };
  }
}
