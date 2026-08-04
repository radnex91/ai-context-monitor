import * as os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { MemoryMetrics } from '../types/metrics';
import { percent } from '../utils/math';

const execFileAsync = promisify(execFile);

interface NvidiaSmiResult {
  gpuName?: string;
  vramTotalMB?: number;
  vramUsedMB?: number;
}

function mb(bytes: number): number {
  return Math.round(bytes / (1024 * 1024));
}

async function readNvidiaSmi(): Promise<NvidiaSmiResult | undefined> {
  try {
    const { stdout } = await execFileAsync('nvidia-smi', [
      '--query-gpu=name,memory.total,memory.used',
      '--format=csv,noheader,nounits',
    ]);
    const [name, totalMiB, usedMiB] = stdout.trim().split('\n')[0].split(',');
    return {
      gpuName: name.trim(),
      vramTotalMB: Math.round(parseFloat(totalMiB)),
      vramUsedMB: Math.round(parseFloat(usedMiB)),
    };
  } catch {
    return undefined;
  }
}

export async function getMemoryMetrics(): Promise<MemoryMetrics> {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const ramUsedMB = mb(usedMem);
  const ramTotalMB = mb(totalMem);

  const gpu = await readNvidiaSmi();

  return {
    ramUsedMB,
    ramTotalMB,
    ramPercent: percent(ramUsedMB, ramTotalMB),
    vramUsedMB: gpu?.vramUsedMB,
    vramTotalMB: gpu?.vramTotalMB,
    vramPercent: gpu ? percent(gpu.vramUsedMB ?? 0, gpu.vramTotalMB ?? 1) : undefined,
    gpuName: gpu?.gpuName,
  };
}
