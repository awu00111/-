/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SensorData {
  temp: number;
  humi: number;
  light: number;
  ntc: number;
  buzz: boolean;       // Alarm state
  servo: number;      // Door lock angle (e.g., 0 for locked, 90 for unlocked)
  motor1: number;     // Fan: 0 = Off, 1 = On, 2 = Auto
  led: number;        // LED: 0 = Off, 1 = On, 2 = Auto
  curtain: number;    // Curtain: 0 = Stop, 1 = Open, 2 = Close
  oled: boolean;      // Screen status
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'tx' | 'rx' | 'info' | 'err';
  text: string;
}

export interface ChartDataPoint {
  time: string;
  temp: number;
  humi: number;
  ntc: number;
  light: number;
}
