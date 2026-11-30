export declare class StreamResampler {
  constructor(fromRate: number, toRate?: number);
  readonly ratio: number;
  readonly taps: number;
  process(input: Float32Array): Float32Array;
}
