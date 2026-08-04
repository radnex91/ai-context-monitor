export type StatusColor = 'green' | 'orange' | 'red';

export function resolveStatusColor(percentage: number): StatusColor {
  if (percentage >= 85) {
    return 'red';
  }
  if (percentage >= 60) {
    return 'orange';
  }
  return 'green';
}
