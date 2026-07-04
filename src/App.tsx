/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Thermometer,
  Droplets,
  Sun,
  Home,
  ShieldAlert,
  Lock,
  Unlock,
  Wind,
  Lightbulb,
  Tv,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  Square,
  Cpu,
  Radio,
  Terminal,
  Settings,
  ArrowUp,
  ArrowDown,
  HelpCircle,
  Activity,
  Play,
  RotateCcw,
  Check,
  AlertTriangle
} from 'lucide-react';
import { SensorData, LogEntry, ChartDataPoint } from './types';
import Sparkline from './components/Sparkline';
import SegmentedControl from './components/SegmentedControl';
import DevicePin from './components/DevicePin';
import EventLogger from './components/EventLogger';
import EnvironmentalChart from './components/EnvironmentalChart';

// Initial default seed points for sparkline trends
const generateInitialTrendData = (): ChartDataPoint[] => {
  const points: ChartDataPoint[] = [];
  const baseTime = Date.now();
  for (let i = 24; i >= 0; i--) {
    const timeString = new Date(baseTime - i * 60000).toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    points.push({
      time: timeString,
      temp: parseFloat((24.2 + Math.sin(i / 2) * 0.4 + Math.random() * 0.1).toFixed(1)),
      humi: parseFloat((55.8 + Math.cos(i / 2) * 1.2 + Math.random() * 0.2).toFixed(1)),
      ntc: parseFloat((25.3 + Math.sin(i / 3) * 0.15 + Math.random() * 0.05).toFixed(1)),
      light: Math.floor(1420 + Math.sin(i / 2) * 110 + Math.random() * 25),
    });
  }
  return points;
};

export default function App() {
  // Core state for sensor parameters
  const [sensorData, setSensorData] = useState<SensorData>({
    temp: 24.5,
    humi: 55.0,
    light: 1420,
    ntc: 25.1,
    buzz: false,
    servo: 0,
    motor1: 2, // 0=Off, 1=On, 2=Auto
    led: 2,    // 0=Off, 1=On, 2=Auto
    curtain: 0, // 0=Stop, 1=Open, 2=Close
    oled: true,
  });

  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);

  // History buffer for sparklines & main trends
  const [chartData, setChartData] = useState<ChartDataPoint[]>(() => generateInitialTrendData());

  // Connection & Serial API states
  const [isConnected, setIsConnected] = useState(false);
  const [selectedPortName, setSelectedPortName] = useState('虚拟串口星闪桥接器');
  const [isAutoSimulating, setIsAutoSimulating] = useState(true);

  // Serial Port instances for Web Serial API support
  const [serialPort, setSerialPort] = useState<any>(null);
  const [serialReader, setSerialReader] = useState<any>(null);
  const [serialWriter, setSerialWriter] = useState<any>(null);

  // System communication logs
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init',
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      type: 'info',
      text: '智能家居控制系统已加载。星闪（NearLink）超低时延空口链路初始化就绪。',
    },
    {
      id: 'bridge',
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      type: 'info',
      text: '当前系统工作于高保真虚拟仿真环境。点击右下角按钮，可调整传感器上报，观察动态反馈。',
    },
  ]);

  // Append a message to the logging stream
  const addLog = (type: 'tx' | 'rx' | 'info' | 'err', text: string) => {
    const timeStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const newLog: LogEntry = {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: timeStr,
      type,
      text,
    };
    setLogs((prev) => [...prev.slice(-99), newLog]);
  };

  // Direct Web Serial connector for hardware boards
  const handleConnectWebSerial = async () => {
    if (isConnected) {
      // Disconnect
      try {
        if (serialReader) {
          await serialReader.cancel();
        }
        if (serialPort) {
          await serialPort.close();
        }
        setSerialPort(null);
        setSerialReader(null);
        setSerialWriter(null);
        setIsConnected(false);
        setSelectedPortName('虚拟串口星闪桥接器');
        addLog('info', '已断开物理串口。回到本地星闪仿真环境。');
      } catch (err) {
        addLog('err', '断开物理串口时发生异常: ' + (err as Error).message);
      }
      return;
    }

    if (!('serial' in navigator)) {
      alert('您的浏览器或当前环境不支持 Web Serial API。推荐在 Chrome / Edge 中全屏打开以体验真实的物理板连接。');
      addLog('err', '浏览器不支持 Web Serial API。已启用离线本地星闪链路仿真。');
      return;
    }

    try {
      addLog('info', '正在请求获取串口连接授权...');
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 115200 });
      setSerialPort(port);
      setIsConnected(true);
      setSelectedPortName('STM32 USB (115200)');
      setIsAutoSimulating(false); // Stop simulation once real hardware is connected
      addLog('info', '成功建立物理串口星闪链路！波特率: 115200 bps');

      // Setup Streams
      const textDecoder = new TextDecoderStream();
      const readableStreamClosed = port.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      setSerialReader(reader);

      const textEncoder = new TextEncoderStream();
      const writableStreamClosed = textEncoder.readable.pipeTo(port.writable);
      const writer = textEncoder.writable.getWriter();
      setSerialWriter(writer);

      // Async loop to read packets
      (async () => {
        let buffer = '';
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) {
              break;
            }
            if (value) {
              buffer += value;
              let index;
              while ((index = buffer.indexOf('\n')) >= 0 || (index = buffer.indexOf('*')) >= 0) {
                const line = buffer.substring(0, index + 1).trim();
                buffer = buffer.substring(index + 1);
                if (line) {
                  parseIncomingFrame(line);
                }
              }
            }
          }
        } catch (readErr) {
          addLog('err', '串口数据流异常中断: ' + (readErr as Error).message);
        } finally {
          reader.releaseLock();
        }
      })();

    } catch (err) {
      addLog('err', '串口打开失败: ' + (err as Error).message);
      setIsConnected(false);
    }
  };

  // Parse strings from STM32 e.g. "$TEMP=24.5,HUMI=55.0,LIGHT=1420,NTC=25.1,BUZZ=0,SERVO=0*"
  const parseIncomingFrame = (frame: string) => {
    addLog('rx', frame);
    if (frame.startsWith('$') && frame.endsWith('*')) {
      try {
        const payload = frame.slice(1, -1);
        const parts = payload.split(',');
        const updates: Partial<SensorData> = {};
        parts.forEach((part) => {
          const [key, val] = part.split('=');
          if (key === 'TEMP') updates.temp = parseFloat(val);
          else if (key === 'HUMI') updates.humi = parseFloat(val);
          else if (key === 'LIGHT') updates.light = parseInt(val);
          else if (key === 'NTC') updates.ntc = parseFloat(val);
          else if (key === 'BUZZ') updates.buzz = val === '1';
          else if (key === 'SERVO') updates.servo = parseInt(val);
          else if (key === 'MOTOR1') updates.motor1 = parseInt(val);
          else if (key === 'LED') updates.led = parseInt(val);
          else if (key === 'CURTAIN') updates.curtain = parseInt(val);
          else if (key === 'OLED') updates.oled = val === '1';
        });
        setSensorData((prev) => ({ ...prev, ...updates }));
      } catch (err) {
        addLog('err', '物理串口接收帧格式有误，解析失败: ' + frame);
      }
    }
  };

  // Send controls down to board/emulation
  const executeCommand = async (cmd: string, val: string | number) => {
    const formattedFrame = `$CMD=${cmd.toUpperCase()},VAL=${val}*`;
    
    // 1. If physical device is connected, pipe directly
    if (isConnected && serialWriter) {
      try {
        await serialWriter.write(formattedFrame + '\n');
        addLog('tx', formattedFrame);
      } catch (err) {
        addLog('err', '物理串口指令发送失败: ' + (err as Error).message);
      }
    } else {
      // 2. Emulate TX and update local state mock
      addLog('tx', formattedFrame);
    }

    // Apply change locally
    setSensorData((prev) => {
      const updated = { ...prev };
      if (cmd === 'motor1') updated.motor1 = Number(val);
      else if (cmd === 'led') updated.led = Number(val);
      else if (cmd === 'curtain') updated.curtain = Number(val);
      else if (cmd === 'buzz') updated.buzz = val === 'on' || val === 1;
      else if (cmd === 'oled') updated.oled = val === 'on' || val === 1;
      else if (cmd === 'servo') updated.servo = val === 'cw' || val === 90 ? 90 : 0;
      return updated;
    });
  };

  // Environment Sensor Auto Fluctuation Simulation Loop
  useEffect(() => {
    if (!isAutoSimulating) return;

    const interval = setInterval(() => {
      setSensorData((prev) => {
        // Soft drift fluctuations
        const dTemp = (Math.random() - 0.5) * 0.15;
        const dHumi = (Math.random() - 0.5) * 0.3;
        const dLight = Math.round((Math.random() - 0.5) * 15);
        const dNtc = (Math.random() - 0.5) * 0.1;

        const nextTemp = Math.max(10, Math.min(42, prev.temp + dTemp));
        const nextHumi = Math.max(20, Math.min(95, prev.humi + dHumi));
        const nextLight = Math.max(100, Math.min(4000, prev.light + dLight));
        const nextNtc = Math.max(10, Math.min(75, prev.ntc + dNtc));

        // Auto Modes behaviors
        let nextBuzz = prev.buzz;
        // If gas temperature/NTC wall spikes extremely, auto alert!
        if (nextNtc > 50 && !prev.buzz) {
          nextBuzz = true;
          addLog('err', '⚠ 星闪警报：NTC 探头室外环境温度异常（超 50℃），触发紧急蜂鸣警报！');
        }

        return {
          ...prev,
          temp: parseFloat(nextTemp.toFixed(1)),
          humi: parseFloat(nextHumi.toFixed(1)),
          light: nextLight,
          ntc: parseFloat(nextNtc.toFixed(1)),
          buzz: nextBuzz,
        };
      });
    }, 2500);

    return () => clearInterval(interval);
  }, [isAutoSimulating]);

  // Update chart data points buffer on sensor updates
  useEffect(() => {
    const timeString = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const newPoint: ChartDataPoint = {
      time: timeString,
      temp: sensorData.temp,
      humi: sensorData.humi,
      ntc: sensorData.ntc,
      light: sensorData.light,
    };

    setChartData((prev) => [...prev.slice(-30), newPoint]);

    // Send a periodic mock report to the log stream to simulate high-fidelity polling
    if (isAutoSimulating && Math.random() > 0.6) {
      const rxFrame = `$TEMP=${sensorData.temp.toFixed(1)},HUMI=${sensorData.humi.toFixed(
        1
      )},LIGHT=${sensorData.light},NTC=${sensorData.ntc.toFixed(1)},BUZZ=${
        sensorData.buzz ? 1 : 0
      },SERVO=${sensorData.servo}*`;
      addLog('rx', rxFrame);
    }
  }, [sensorData.temp, sensorData.humi, sensorData.light, sensorData.ntc, sensorData.buzz, sensorData.servo]);

  // Buffer lists for each card to draw individual sparkline charts
  const sparklineBuffers = useMemo(() => {
    const temp: number[] = [];
    const humi: number[] = [];
    const light: number[] = [];
    const ntc: number[] = [];

    chartData.forEach((d) => {
      temp.push(d.temp);
      humi.push(d.humi);
      light.push(d.light);
      ntc.push(d.ntc);
    });

    return { temp, humi, light, ntc };
  }, [chartData]);

  // Direct simulation helper triggers
  const handleUpdateSimulatedSensor = (data: Partial<SensorData>) => {
    setSensorData((prev) => ({ ...prev, ...data }));
  };

  return (
    <div className="min-h-screen bg-gradient-to-tr from-[#EEF2FF] via-[#F4F3FF] to-[#FFF1F2] text-slate-800 font-sans antialiased pb-10 relative overflow-hidden">
      
      {/* Floating decorative glass backdrop orbs */}
      <div className="absolute top-[-10%] right-[-10%] w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] rounded-full bg-gradient-to-br from-indigo-300/25 to-purple-300/25 blur-[120px] pointer-events-none animate-float-1 z-0" />
      <div className="absolute bottom-[10%] left-[-15%] w-[45vw] h-[45vw] max-w-[500px] max-h-[500px] rounded-full bg-gradient-to-br from-sky-300/25 to-emerald-300/20 blur-[100px] pointer-events-none animate-float-2 z-0" />
      <div className="absolute top-[35%] right-[15%] w-[35vw] h-[35vw] max-w-[400px] max-h-[400px] rounded-full bg-gradient-to-br from-pink-300/20 to-amber-300/20 blur-[90px] pointer-events-none animate-float-3 z-0" />
      
      {/* ── HEADER NAVIGATION ────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-white/45 backdrop-blur-xl border border-white/50 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 max-w-7xl mx-auto md:my-4 md:rounded-2xl shadow-lg shadow-slate-200/10 relative">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-600/10">
            <Home className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
              <span>智能家居控制中心</span>
              <span className="px-1.5 py-0.5 bg-white/50 border border-white/60 text-slate-500 rounded text-[9px] font-mono font-medium uppercase tracking-wider">v3.0.0</span>
            </h1>
            <p className="text-[11px] text-slate-500 font-semibold tracking-wide flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 inline-block" />
              STM32F103 · NearLink WS63 星闪低时延架构
            </p>
          </div>
        </div>

        {/* Port settings / connection indicators */}
        <div className="flex items-center flex-wrap gap-2.5">
          <div className="flex items-center gap-2 bg-white/40 border border-white/40 px-3.5 py-2 rounded-xl shadow-sm">
            <span className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            <span className="text-xs font-bold text-slate-700 font-mono">
              {isConnected ? selectedPortName : '仿真系统离线'}
            </span>
          </div>

          <button
            onClick={handleConnectWebSerial}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer border ${
              isConnected
                ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                : 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-600/10'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{isConnected ? '断开物理硬件' : '连接物理串口板'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 md:px-6 space-y-6">

        {/* ── 1. TOP ENVIRONMENTAL CARDS (RE-DESIGNED) ───────────────────── */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 relative z-10">
          
          {/* Card: Temperature */}
          <div className="glass-card rounded-2xl p-5 transition-all flex flex-col justify-between relative overflow-hidden group select-none min-h-[142px]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-sans">房间温度</p>
                <div className="flex items-baseline mt-1">
                  <span className="text-3xl font-black text-slate-800 tracking-tight">{sensorData.temp}</span>
                  <span className="text-base font-bold text-slate-400 ml-1">°C</span>
                </div>
              </div>
              <div className="w-11 h-11 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-600">
                <Thermometer className="w-5 h-5" />
              </div>
            </div>
            
            {/* Soft Trend & status badge */}
            <div className="mt-4 flex items-center justify-between">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                sensorData.temp > 28
                  ? 'bg-orange-50/60 text-orange-600 border-orange-200/60'
                  : sensorData.temp < 16
                  ? 'bg-blue-50/60 text-blue-600 border-blue-200/60'
                  : 'bg-emerald-50/60 text-emerald-600 border-emerald-200/60'
              }`}>
                {sensorData.temp > 28 ? '偏高' : sensorData.temp < 16 ? '偏低' : '适宜'}
              </span>
              <div className="w-24 shrink-0">
                <Sparkline data={sparklineBuffers.temp} color="#f97316" />
              </div>
            </div>
          </div>

          {/* Card: Humidity */}
          <div className="glass-card rounded-2xl p-5 transition-all flex flex-col justify-between relative overflow-hidden group select-none min-h-[142px]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-sans">房间湿度</p>
                <div className="flex items-baseline mt-1">
                  <span className="text-3xl font-black text-slate-800 tracking-tight">{sensorData.humi}</span>
                  <span className="text-base font-bold text-slate-400 ml-1">%</span>
                </div>
              </div>
              <div className="w-11 h-11 rounded-full bg-sky-500/10 flex items-center justify-center text-sky-600">
                <Droplets className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                sensorData.humi > 70
                  ? 'bg-blue-50/60 text-blue-600 border-blue-200/60'
                  : sensorData.humi < 35
                  ? 'bg-orange-50/60 text-orange-600 border-orange-200/60'
                  : 'bg-emerald-50/60 text-emerald-600 border-emerald-200/60'
              }`}>
                {sensorData.humi > 70 ? '过湿' : sensorData.humi < 35 ? '干燥' : '湿润度佳'}
              </span>
              <div className="w-24 shrink-0">
                <Sparkline data={sparklineBuffers.humi} color="#0ea5e9" />
              </div>
            </div>
          </div>

          {/* Card: Light Sensor */}
          <div className="glass-card rounded-2xl p-5 transition-all flex flex-col justify-between relative overflow-hidden group select-none min-h-[142px]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-sans">环境光照</p>
                <div className="flex items-baseline mt-1">
                  <span className="text-3xl font-black text-slate-800 tracking-tight">{sensorData.light}</span>
                  <span className="text-xs font-bold text-slate-400 ml-1">Lxs</span>
                </div>
              </div>
              <div className="w-11 h-11 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-600">
                <Sun className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                sensorData.light > 2500
                  ? 'bg-amber-50/60 text-amber-600 border-amber-200/60'
                  : 'bg-slate-50/60 text-slate-500 border-slate-200/60'
              }`}>
                {sensorData.light > 2500 ? '极强光' : '温和环境'}
              </span>
              <div className="w-24 shrink-0">
                <Sparkline data={sparklineBuffers.light} color="#f59e0b" />
              </div>
            </div>
          </div>

          {/* Card: Wall NTC */}
          <div className="glass-card rounded-2xl p-5 transition-all flex flex-col justify-between relative overflow-hidden group select-none min-h-[142px]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-sans">室外环境温度</p>
                <div className="flex items-baseline mt-1">
                  <span className="text-3xl font-black text-slate-800 tracking-tight">{sensorData.ntc}</span>
                  <span className="text-base font-bold text-slate-400 ml-1">°C</span>
                </div>
              </div>
              <div className="w-11 h-11 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                <Home className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                sensorData.ntc > 45 ? 'bg-rose-50/60 text-rose-600 border-rose-200/60' : 'bg-emerald-50/60 text-emerald-600 border-emerald-200/60'
              }`}>
                {sensorData.ntc > 45 ? '极高!' : '安全常温'}
              </span>
              <div className="w-24 shrink-0">
                <Sparkline data={sparklineBuffers.ntc} color="#10b981" />
              </div>
            </div>
          </div>

          {/* Card: Alarm status */}
          <div className={`rounded-2xl p-5 shadow-sm transition-all flex flex-col justify-between select-none min-h-[142px] ${
            sensorData.buzz 
              ? 'animate-alarm-card shadow-[0_8px_32px_0_rgba(239,68,68,0.15)]' 
              : 'glass-card'
          }`}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-sans">安防警报</p>
                <div className="flex items-baseline mt-1">
                  <span className={`text-2xl font-black tracking-tight ${sensorData.buzz ? 'text-rose-600' : 'text-slate-800'}`}>
                    {sensorData.buzz ? '警报触发中' : '全系统静音'}
                  </span>
                </div>
              </div>
              <div className={`w-11 h-11 rounded-full flex items-center justify-center ${
                sensorData.buzz ? 'bg-rose-500 text-white animate-bounce shadow-md shadow-rose-500/25' : 'bg-slate-100/50 text-slate-500'
              }`}>
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-semibold uppercase">
                <span className={`w-2 h-2 rounded-full ${sensorData.buzz ? 'bg-rose-500 animate-ping' : 'bg-slate-300'}`} />
                <span>{sensorData.buzz ? '警铃大作中' : '红外警报器安全'}</span>
              </div>
            </div>
          </div>

          {/* Card: Servo Door Lock */}
          <div className="glass-card rounded-2xl p-5 transition-all flex flex-col justify-between relative overflow-hidden group select-none min-h-[142px]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-sans">智能门锁</p>
                <div className="flex items-baseline mt-1">
                  <span className="text-2xl font-black text-slate-800 tracking-tight">
                    {sensorData.servo > 10 ? '已解锁' : '机械紧锁'}
                  </span>
                  {sensorData.servo > 10 && (
                    <span className="text-xs font-mono font-semibold text-slate-400 ml-1">({sensorData.servo}°)</span>
                  )}
                </div>
              </div>
              <div className={`w-11 h-11 rounded-full flex items-center justify-center ${
                sensorData.servo > 10 ? 'bg-purple-500 text-white shadow-md shadow-purple-500/20' : 'bg-slate-100/50 text-slate-500'
              }`}>
                {sensorData.servo > 10 ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                <span className={`w-1.5 h-1.5 rounded-full ${sensorData.servo > 10 ? 'bg-purple-400 animate-pulse' : 'bg-emerald-500'}`} />
                <span>{sensorData.servo > 10 ? '舵机开角正常' : '安全落锁'}</span>
              </div>
            </div>
          </div>

        </section>

        {/* ── 2. CORE SYSTEM LAYOUT: BLUEPRINT & CONTROLS ───────────────────── */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          
          {/* LEFT COLUMN: FLOOR PLAN & SERIAL MONITOR */}
          <div className="xl:col-span-7 flex flex-col gap-6 relative z-10">
            
            {/* 2D Floor Plan Blueprint */}
            <div className="glass-panel rounded-2xl shadow-lg shadow-slate-200/10 overflow-hidden flex flex-col h-[480px] relative">
              {/* Floor Plan Header Banner */}
              <div className="px-5 py-4 border-b border-white/20 flex items-center justify-between select-none bg-white/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse" />
                  <h3 className="text-sm font-extrabold text-slate-800 tracking-tight uppercase flex items-center gap-1.5">
                    全屋户型俯视图
                  </h3>
                </div>
                <div className="flex items-center gap-4 text-xs font-semibold text-slate-400 font-mono">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500 inline-block" />
                    温度
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 inline-block" />
                    湿度
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />
                    照明
                  </span>
                </div>
              </div>

              {/* Architectural Canvas Grid */}
              <div className="flex-1 bg-slate-50/50 bg-dot-grid relative p-4 overflow-hidden select-none flex items-center justify-center rounded-2xl border border-white/50 shadow-inner">
              
              {/* Main 5:3 Aspect Responsive Wrapper */}
              <div className="w-full aspect-[5/3] relative overflow-visible max-w-[760px] mx-auto">
                
                {/* Unified SVG Layout (strict 1:1 mapping of rooms and walls) */}
                <svg className="absolute inset-0 w-full h-full z-0 pointer-events-none" viewBox="0 0 500 300" preserveAspectRatio="none">
                  <defs>
                    <radialGradient id="led-glow-grad" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FCD34D" stopOpacity="0.45" />
                      <stop offset="60%" stopColor="#FCD34D" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#FCD34D" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="fan-glow-grad" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#818CF8" stopOpacity="0.35" />
                      <stop offset="65%" stopColor="#818CF8" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="buzzer-glow-grad" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#EF4444" stopOpacity="0.45" />
                      <stop offset="60%" stopColor="#EF4444" stopOpacity="0.12" />
                      <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  {/* Room Fills with subtle differences */}
                  {/* 1. Bedroom (卧室): X: 40 -> 250, Y: 30 -> 150 */}
                  <rect x="40" y="30" width="210" height="120" fill="rgba(255, 255, 255, 0.75)" rx="6" />
                  
                  {/* 2. Entrance (玄关): X: 250 -> 460, Y: 30 -> 150 */}
                  <rect x="250" y="30" width="210" height="120" fill="rgba(248, 250, 252, 0.7)" rx="6" />
                  
                  {/* 3. Living Room (客厅): X: 40 -> 460, Y: 150 -> 270 */}
                  <rect x="40" y="150" width="420" height="120" fill="rgba(241, 245, 249, 0.75)" rx="6" />

                  {/* Micro grid pattern overlays */}
                  <g opacity="0.1">
                    <line x1="40" y1="60" x2="460" y2="60" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="40" y1="90" x2="460" y2="90" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="40" y1="120" x2="460" y2="120" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="40" y1="180" x2="460" y2="180" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="40" y1="210" x2="460" y2="210" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="40" y1="240" x2="460" y2="240" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="110" y1="30" x2="110" y2="270" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="180" y1="30" x2="180" y2="270" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="250" y1="30" x2="250" y2="270" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="320" y1="30" x2="320" y2="270" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                    <line x1="390" y1="30" x2="390" y2="270" stroke="#64748B" strokeWidth="0.5" strokeDasharray="2,2" />
                  </g>

                  {/* Room Labels */}
                  <g opacity="0.35" style={{ userSelect: 'none' }}>
                    <text x="145" y="80" fill="#475569" fontSize="10" fontWeight="800" letterSpacing="1.5" textAnchor="middle">卧室 BEDROOM</text>
                    <text x="355" y="80" fill="#475569" fontSize="10" fontWeight="800" letterSpacing="1.5" textAnchor="middle">玄关 FOYER</text>
                    <text x="250" y="200" fill="#475569" fontSize="10" fontWeight="800" letterSpacing="1.5" textAnchor="middle">客厅 LIVING ROOM</text>
                  </g>

                  {/* State Glow Overlays */}
                  {(sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500)) && (
                    <circle cx="65" cy="60" r="50" fill="url(#led-glow-grad)" className="transition-all duration-500" />
                  )}
                  {(sensorData.motor1 === 1 || sensorData.motor1 === 2) && (
                    <circle cx="250" cy="220" r="45" fill="url(#fan-glow-grad)" className="transition-all duration-500" />
                  )}
                  {sensorData.buzz && (
                    <circle cx="482" cy="288" r="30" fill="url(#buzzer-glow-grad)" className="animate-pulse" />
                  )}

                  {/* Left Wall Window Cyan Line */}
                  <line x1="40" y1="50" x2="40" y2="130" stroke="#06B6D4" strokeWidth="3" strokeLinecap="round" />

                  {/* Window Curtain slider */}
                  <rect 
                    x="42" 
                    y="50" 
                    width="6" 
                    height={sensorData.curtain === 1 ? 15 : sensorData.curtain === 2 ? 80 : 45} 
                    fill="#A855F7" 
                    fillOpacity="0.75"
                    rx="1.5" 
                    className="transition-all duration-1000 ease-in-out" 
                  />

                  {/* Walls: thin solid slate outline */}
                  <rect x="40" y="30" width="420" height="240" fill="none" stroke="#64748B" strokeWidth="1.5" strokeLinejoin="round" rx="6" />
                  <line x1="250" y1="30" x2="250" y2="150" stroke="#64748B" strokeWidth="1.5" />
                  <line x1="40" y1="150" x2="250" y2="150" stroke="#64748B" strokeWidth="1.5" />
                  <line x1="250" y1="150" x2="270" y2="150" stroke="#64748B" strokeWidth="1.5" />
                  <line x1="310" y1="150" x2="460" y2="150" stroke="#64748B" strokeWidth="1.5" />

                  {/* Door Swing Guides */}
                  <path d="M 270 150 A 40 40 0 0 1 310 150" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3,3" />
                  <path d="M 460 90 A 40 40 0 0 0 420 130" fill="none" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3,3" />

                  {/* Rotating Entrance Door */}
                  <line
                    x1="460"
                    y1="130"
                    x2="460"
                    y2="90"
                    stroke="#A855F7"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    style={{
                      transform: `rotate(${sensorData.servo > 10 ? -90 : 0}deg)`,
                      transformOrigin: '460px 130px',
                      transition: 'transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
                    }}
                  />

                  {/* Rotating Ceiling Fan Blades */}
                  <g 
                    style={{ 
                      transformOrigin: '250px 220px',
                      animation: (sensorData.motor1 === 1 || sensorData.motor1 === 2) ? 'fan-spin-fast 1.5s linear infinite' : 'none'
                    }}
                  >
                    <circle cx="250" cy="220" r="4" fill="#94A3B8" />
                    <line x1="250" y1="220" x2="250" y2="202" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
                    <line x1="250" y1="220" x2="265" y2="229" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
                    <line x1="250" y1="220" x2="235" y2="229" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
                  </g>

                  {/* Hardware representations */}
                  <circle cx="65" cy="60" r="4" fill={sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500) ? '#F59E0B' : '#94A3B8'} />
                  <rect x="445" y="52" width="10" height="12" rx="1" fill="#3B82F6" opacity="0.8" />
                  <circle cx="461" cy="210" r="2.5" fill="#F59E0B" />
                  <circle cx="461" cy="260" r="4" fill="#EF4444" />
                </svg>

                {/* 1. LED Light Node */}
                <DevicePin
                  id="light"
                  x="13.0%"
                  y="20.0%"
                  icon={Lightbulb}
                  label="卧室灯光"
                  value={sensorData.led === 1 ? '已开启' : sensorData.led === 0 ? '已关闭' : '自动感知'}
                  isActive={sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500)}
                  colorClass={
                    selectedDevice === 'light'
                      ? 'text-amber-500 bg-amber-50/90 border-amber-400 ring-4 ring-amber-400/50 scale-110 shadow-lg'
                      : (sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500))
                      ? 'text-amber-500 bg-amber-50/80 border-amber-200 shadow-sm'
                      : 'text-slate-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-amber-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'light' ? null : 'light')}
                />

                {/* 2. Window Curtain Node */}
                <DevicePin
                  id="curtain"
                  x="13.0%"
                  y="36.7%"
                  icon={Tv}
                  label="电动窗帘"
                  value={sensorData.curtain === 1 ? '打开中' : sensorData.curtain === 2 ? '关闭中' : '中途停顿'}
                  isActive={sensorData.curtain > 0}
                  colorClass={
                    selectedDevice === 'curtain'
                      ? 'text-purple-600 bg-purple-50/90 border-purple-400 ring-4 ring-purple-400/50 scale-110 shadow-lg'
                      : sensorData.curtain > 0
                      ? 'text-purple-500 bg-purple-50/80 border-purple-200 shadow-sm'
                      : 'text-slate-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-purple-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'curtain' ? null : 'curtain')}
                />

                {/* 3. DHT11 Node */}
                <DevicePin
                  id="dht11"
                  x="87.0%"
                  y="20.0%"
                  icon={Activity}
                  label="星闪温湿计"
                  value={`${sensorData.temp}°C / ${sensorData.humi}%`}
                  isActive={true}
                  colorClass={
                    selectedDevice === 'dht11'
                      ? 'text-sky-600 bg-sky-50/90 border-sky-400 ring-4 ring-sky-400/50 scale-110 shadow-lg'
                      : 'text-sky-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-sky-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'dht11' ? null : 'dht11')}
                />

                {/* 4. Entrance Door Lock (Servo) */}
                <DevicePin
                  id="servo"
                  x="87.0%"
                  y="36.7%"
                  icon={sensorData.servo > 10 ? Unlock : Lock}
                  label="安全门锁"
                  value={sensorData.servo > 10 ? '已开启' : '已闭合'}
                  isActive={sensorData.servo > 10}
                  colorClass={
                    selectedDevice === 'servo'
                      ? 'text-purple-600 bg-purple-50/90 border-purple-400 ring-4 ring-purple-400/50 scale-110 shadow-lg'
                      : sensorData.servo > 10
                      ? 'text-purple-500 bg-purple-50/80 border-purple-200 shadow-sm'
                      : 'text-slate-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-purple-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'servo' ? null : 'servo')}
                />

                {/* 5. Ceiling Fan (motor1) */}
                <DevicePin
                  id="fan"
                  x="50.0%"
                  y="73.3%"
                  icon={Wind}
                  label="新风风扇"
                  value={sensorData.motor1 === 1 ? '恒速运转' : sensorData.motor1 === 0 ? '已停止' : '自适应风'}
                  isActive={sensorData.motor1 === 1 || sensorData.motor1 === 2}
                  colorClass={
                    selectedDevice === 'fan'
                      ? 'text-indigo-600 bg-indigo-50/90 border-indigo-400 ring-4 ring-indigo-400/50 scale-110 shadow-lg'
                      : sensorData.motor1 > 0
                      ? 'text-indigo-500 bg-indigo-50/80 border-indigo-200 shadow-sm'
                      : 'text-slate-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-indigo-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'fan' ? null : 'fan')}
                />

                {/* 6. Thermal sensor (ntc) */}
                <DevicePin
                  id="ntc"
                  x="78.0%"
                  y="91.7%"
                  icon={Thermometer}
                  label="壁挂测温"
                  value={`${sensorData.ntc}°C`}
                  isActive={sensorData.ntc > 45}
                  colorClass={
                    selectedDevice === 'ntc'
                      ? 'text-rose-600 bg-rose-50/90 border-rose-400 ring-4 ring-rose-400/50 scale-110 shadow-lg'
                      : sensorData.ntc > 45
                      ? 'text-rose-500 bg-rose-50/80 border-rose-300 animate-pulse'
                      : 'text-emerald-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-rose-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'ntc' ? null : 'ntc')}
                />

                {/* 7. Ambient light sensor (lightsensor) */}
                <DevicePin
                  id="lightsensor"
                  x="94.4%"
                  y="70.0%"
                  icon={Sun}
                  label="环境光照"
                  value={`${sensorData.light} Lxs`}
                  isActive={sensorData.light > 2500}
                  colorClass={
                    selectedDevice === 'lightsensor'
                      ? 'text-amber-500 bg-amber-50/90 border-amber-400 ring-4 ring-amber-400/50 scale-110 shadow-lg'
                      : 'text-amber-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-amber-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'lightsensor' ? null : 'lightsensor')}
                />

                {/* 8. Buzzer alarm (buzz) */}
                <DevicePin
                  id="buzz"
                  x="94.4%"
                  y="91.7%"
                  icon={ShieldAlert}
                  label="安防警报"
                  value={sensorData.buzz ? '防守报警' : '全守护'}
                  isActive={sensorData.buzz}
                  colorClass={
                    selectedDevice === 'buzz'
                      ? 'text-rose-600 bg-rose-50/90 border-rose-400 ring-4 ring-rose-400/50 scale-110 shadow-lg'
                      : sensorData.buzz
                      ? 'text-rose-500 bg-rose-50/80 border-rose-200 animate-bounce'
                      : 'text-slate-500 bg-white/85 border-slate-200/80 shadow-sm hover:bg-white/95 hover:border-slate-300'
                  }
                  pulseColor="bg-rose-400"
                  onClick={() => setSelectedDevice(selectedDevice === 'buzz' ? null : 'buzz')}
                />

              </div>
            </div>
          </div>

            {/* Serial Communication Monitor */}
            <EventLogger
              logs={logs}
              onClear={() => setLogs([])}
              isConnected={isConnected}
              portName={isConnected ? selectedPortName : undefined}
            />

          </div>

          {/* RIGHT COLUMN: SMART CONTROL BOARD & PANEL */}
          <div className="xl:col-span-5 flex flex-col gap-6 relative z-10">
            
            {/* Control Panel Widget Wrapper */}
            <div className="glass-panel rounded-2xl p-6 shadow-lg shadow-slate-200/10 flex flex-col relative transition-all duration-300 h-[420px]">
              
              {/* Header with Back button if a device is selected */}
              <div className="flex items-center justify-between pb-4 border-b border-white/20 mb-5 select-none">
                <div className="flex items-center gap-2">
                  <Settings className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-sm font-extrabold text-slate-800 tracking-tight">
                    {selectedDevice ? '设备高级控制' : '智能设备控制中控'}
                  </h3>
                </div>
                {selectedDevice ? (
                  <button
                    onClick={() => setSelectedDevice(null)}
                    className="text-[10px] font-bold px-2.5 py-1 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-600 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <span>返回全部</span>
                  </button>
                ) : (
                  <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">REALTIME CONTROLS</span>
                )}
              </div>

              {/* ────────────────── DEVICE-SPECIFIC DETAILED CARD ────────────────── */}
              {selectedDevice ? (
                <div className="flex-1 flex flex-col justify-between">
                  
                  {/* Device Header Detail */}
                  {selectedDevice === 'light' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-2xl ${sensorData.led > 0 ? 'bg-amber-100 text-amber-600 animate-pulse' : 'bg-slate-100 text-slate-400'}`}>
                            <Lightbulb className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">卧室智能 LED 吸顶灯</h4>
                            <p className="text-xs text-slate-400 mt-0.5">安装于主卧左侧，支持自动光敏补光与手动恒亮</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          sensorData.led === 1 ? 'bg-yellow-100 text-yellow-700' : sensorData.led === 2 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {sensorData.led === 1 ? '● 手动运行中' : sensorData.led === 2 ? '● 光敏自动守护' : '○ 已关闭'}
                        </span>
                      </div>

                      {/* Numeric status visualization */}
                      <div className="grid grid-cols-2 gap-3 bg-white/20 p-3 rounded-xl border border-white/20">
                        <div className="text-center p-2">
                          <span className="text-[10px] font-bold text-slate-400 block">当前光敏照度</span>
                          <span className="text-lg font-black text-slate-800 font-mono">{sensorData.light} <span className="text-xs font-semibold">Lxs</span></span>
                        </div>
                        <div className="text-center p-2 border-l border-white/20">
                          <span className="text-[10px] font-bold text-slate-400 block">灯泡负载状态</span>
                          <span className="text-lg font-black text-amber-600 font-mono">
                            {(sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500)) ? '100%' : '0%'}
                          </span>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="space-y-2 pt-2">
                        <label className="text-[11px] font-bold text-slate-400 block">选择工作运行模式</label>
                        <SegmentedControl
                          options={[
                            { label: '自动感应', value: 2 },
                            { label: '强开模式', value: 1 },
                            { label: '彻底关闭', value: 0 },
                          ]}
                          value={sensorData.led}
                          onChange={(val) => executeCommand('led', val)}
                          accentColor="bg-amber-500"
                        />
                        <p className="text-[10px] text-slate-400 italic">自动感应模式下，当环境照度低于 1500 Lux 时灯泡将自动亮起补光。</p>
                      </div>
                    </div>
                  )}

                  {selectedDevice === 'curtain' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-2xl ${sensorData.curtain > 0 ? 'bg-purple-100 text-purple-600' : 'bg-slate-100 text-slate-400'}`}>
                            <Tv className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">电动双向窗帘</h4>
                            <p className="text-xs text-slate-400 mt-0.5">步进电机控制，支持左侧窗户精细遮光</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          sensorData.curtain > 0 ? 'bg-purple-100 text-purple-700 animate-pulse' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {sensorData.curtain === 1 ? '● 正在展开' : sensorData.curtain === 2 ? '● 正在拉合' : '○ 已停止'}
                        </span>
                      </div>

                      {/* Interactive Slider representation */}
                      <div className="bg-white/20 p-4 rounded-xl border border-white/20 space-y-3">
                        <div className="flex justify-between items-center text-[11px] font-bold text-slate-500">
                          <span>行程百分比 (步进估计)</span>
                          <span className="font-mono text-purple-600 font-extrabold">
                            {sensorData.curtain === 1 ? '10% (卷起)' : sensorData.curtain === 2 ? '100% (合拢)' : '50% (中途停止)'}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden p-[1px]">
                          <div 
                            className="h-full bg-purple-500 rounded-full transition-all duration-1000 ease-in-out"
                            style={{ width: sensorData.curtain === 1 ? '15%' : sensorData.curtain === 2 ? '100%' : '50%' }}
                          />
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="space-y-2 pt-2">
                        <label className="text-[11px] font-bold text-slate-400 block">行程微调指令</label>
                        <div className="flex bg-white/30 backdrop-blur-sm p-1 rounded-xl border border-white/30 shadow-inner w-full">
                          <button
                            onClick={() => executeCommand('curtain', 1)}
                            className={`flex-1 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                              sensorData.curtain === 1 ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                            <span>打开 (1)</span>
                          </button>
                          <button
                            onClick={() => executeCommand('curtain', 0)}
                            className={`flex-1 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                              sensorData.curtain === 0 ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <Square className="w-3.5 h-3.5" />
                            <span>停下 (0)</span>
                          </button>
                          <button
                            onClick={() => executeCommand('curtain', 2)}
                            className={`flex-1 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                              sensorData.curtain === 2 ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                            <span>拉合 (2)</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedDevice === 'dht11' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-3 rounded-2xl bg-sky-100 text-sky-600">
                            <Activity className="w-6 h-6 animate-pulse" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">星闪温湿度计 (DHT11)</h4>
                            <p className="text-xs text-slate-400 mt-0.5">微瓦极速数据链，玄关空气微循环监测</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                          ● 星闪在线
                        </span>
                      </div>

                      {/* Dynamic Gauges representation */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="bg-sky-50/40 border border-sky-100/30 p-3.5 rounded-xl text-center">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">卧室温度</span>
                          <div className="text-2xl font-black text-sky-600 font-mono">{sensorData.temp}<span className="text-sm font-semibold">°C</span></div>
                          <div className="text-[9px] text-slate-400 mt-1 font-medium">体感较舒适</div>
                        </div>
                        <div className="bg-indigo-50/40 border border-indigo-100/30 p-3.5 rounded-xl text-center">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">卧室相对湿度</span>
                          <div className="text-2xl font-black text-indigo-600 font-mono">{sensorData.humi}<span className="text-sm font-semibold">%</span></div>
                          <div className="text-[9px] text-slate-400 mt-1 font-medium">湿度适中</div>
                        </div>
                      </div>

                      <p className="text-[10px] text-slate-400 italic">
                        星闪（NearLink）超高速低时延通讯，实测温度与湿度周期性每500毫秒稳定上报。
                      </p>
                    </div>
                  )}

                  {selectedDevice === 'servo' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-2xl ${sensorData.servo > 10 ? 'bg-purple-100 text-purple-600' : 'bg-slate-100 text-slate-500'}`}>
                            {sensorData.servo > 10 ? <Unlock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">玄关门锁 180° 舵机</h4>
                            <p className="text-xs text-slate-400 mt-0.5">步进安全锁，0°闭合，90°完全开门</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          sensorData.servo > 10 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {sensorData.servo > 10 ? '● 已开门/未锁' : '● 已上锁/安全'}
                        </span>
                      </div>

                      {/* Angular Knob / Status feedback */}
                      <div className="bg-white/20 p-4 rounded-xl border border-white/20 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block">舵机旋转目标角</span>
                          <span className="text-xl font-black text-slate-800 font-mono">{sensorData.servo}°</span>
                        </div>
                        <div className="w-16 h-16 rounded-full border-4 border-slate-200 relative flex items-center justify-center">
                          <div 
                            className="w-1 h-7 bg-purple-600 absolute bottom-1/2 origin-bottom rounded-full transition-transform duration-500"
                            style={{ transform: `rotate(${sensorData.servo}deg)` }}
                          />
                          <span className="text-[8px] font-mono text-slate-400 absolute bottom-1">180° MAX</span>
                        </div>
                      </div>

                      {/* Switch */}
                      <div className="flex items-center justify-between p-3 bg-white/30 rounded-xl border border-white/20">
                        <span className="text-xs font-bold text-slate-700">物理开门开关 (旋转 90 度)</span>
                        <label className="relative inline-flex items-center cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={sensorData.servo > 10}
                            onChange={(e) => executeCommand('servo', e.target.checked ? 90 : 0)}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600" />
                        </label>
                      </div>
                    </div>
                  )}

                  {selectedDevice === 'fan' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-2xl ${sensorData.motor1 > 0 ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                            <Wind className={`w-6 h-6 ${(sensorData.motor1 === 1 || sensorData.motor1 === 2) ? 'animate-fan-spin' : ''}`} />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">客厅新风静音风扇</h4>
                            <p className="text-xs text-slate-400 mt-0.5">降噪大风量，智能结合温度进行自适应温控</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          sensorData.motor1 === 1 ? 'bg-indigo-100 text-indigo-700' : sensorData.motor1 === 2 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {sensorData.motor1 === 1 ? '● 强制运转' : sensorData.motor1 === 2 ? '● 温控自适应' : '○ 已静止'}
                        </span>
                      </div>

                      {/* Numeric detail */}
                      <div className="bg-white/20 p-3.5 rounded-xl border border-white/20 grid grid-cols-2 gap-3 text-center">
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block">客厅环境温度</span>
                          <span className="text-lg font-black text-slate-800 font-mono">{sensorData.temp}°C</span>
                        </div>
                        <div className="border-l border-white/20">
                          <span className="text-[10px] font-bold text-slate-400 block">新风扇转速</span>
                          <span className="text-lg font-black text-indigo-600 font-mono">
                            {sensorData.motor1 === 1 ? '3200 RPM' : sensorData.motor1 === 2 ? '智能自适应' : '0 RPM'}
                          </span>
                        </div>
                      </div>

                      {/* Mode segmented controls */}
                      <div className="space-y-2 pt-2">
                        <label className="text-[11px] font-bold text-slate-400 block">新风电机转速策略</label>
                        <SegmentedControl
                          options={[
                            { label: '温控自动', value: 2 },
                            { label: '恒速运行', value: 1 },
                            { label: '彻底暂停', value: 0 },
                          ]}
                          value={sensorData.motor1}
                          onChange={(val) => executeCommand('motor1', val)}
                          accentColor="bg-indigo-600"
                        />
                        <p className="text-[10px] text-slate-400 italic">温控自动模式下，系统会根据 DHT11 采集温度自动调控电机档位。</p>
                      </div>
                    </div>
                  )}

                  {selectedDevice === 'ntc' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-2xl ${sensorData.ntc > 45 ? 'bg-rose-100 text-rose-600 animate-bounce' : 'bg-emerald-100 text-emerald-600'}`}>
                            <Thermometer className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">壁挂 NTC 热敏测温</h4>
                            <p className="text-xs text-slate-400 mt-0.5">热敏电阻阻抗转换，用于厨房等高热安全检测</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          sensorData.ntc > 45 ? 'bg-rose-100 text-rose-700 animate-pulse' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                          {sensorData.ntc > 45 ? '● 报警拉响' : '● 监护常绿'}
                        </span>
                      </div>

                      {/* Display metric big box */}
                      <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 text-center">
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">壁挂热敏精准温度</span>
                        <div className="text-3xl font-black text-rose-500 font-mono mt-1">{sensorData.ntc}<span className="text-sm font-semibold">°C</span></div>
                        <div className="text-[10px] text-slate-400 mt-2 font-medium">
                          {sensorData.ntc > 45 ? '⚠️ 高于火警阀值 (45.0°C)，请务必开窗排热！' : '厨房及室外挂件安全正常。'}
                        </div>
                      </div>

                      <p className="text-[10px] text-slate-400 italic">
                        该热敏探针作为高安全防备外设，已在物理微控制器设定了45°C上限红线警报联动机制。
                      </p>
                    </div>
                  )}

                  {selectedDevice === 'lightsensor' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-3 rounded-2xl bg-amber-100 text-amber-500">
                            <Sun className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">环境光敏照度计</h4>
                            <p className="text-xs text-slate-400 mt-0.5">光阻敏度计算模型，外挂于室外右外墙侧</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">
                          ● 在线感光中
                        </span>
                      </div>

                      {/* High Lux Warning/Show metric */}
                      <div className="bg-white/20 p-4 rounded-xl border border-white/20 space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                          <span>照度能级曲线</span>
                          <span className="font-mono text-amber-600 font-black">{sensorData.light} Lxs</span>
                        </div>
                        <div className="h-2.5 w-full bg-slate-200 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all duration-500"
                            style={{ width: `${Math.min(100, (sensorData.light / 4095) * 100)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[8px] font-bold text-slate-400 font-mono">
                          <span>0 Lux (极暗)</span>
                          <span>4095 Lux (极亮)</span>
                        </div>
                      </div>

                      <p className="text-[10px] text-slate-400 italic">
                        该光敏传感器已與主卧 LED 灯光实现软件星闪策略联动。
                      </p>
                    </div>
                  )}

                  {selectedDevice === 'buzz' && (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-2xl ${sensorData.buzz ? 'bg-rose-100 text-rose-600 animate-bounce' : 'bg-slate-100 text-slate-400'}`}>
                            <ShieldAlert className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-800">5V 主动有源蜂鸣器</h4>
                            <p className="text-xs text-slate-400 mt-0.5">安防哨所防卫系统，高分贝突发报警输出</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          sensorData.buzz ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {sensorData.buzz ? '● 正在拉响' : '○ 守护静默中'}
                        </span>
                      </div>

                      {/* Alarm details */}
                      <div className={`p-4 rounded-xl border transition-all text-center ${
                        sensorData.buzz ? 'bg-rose-50 border-rose-300 animate-pulse' : 'bg-white/20 border-white/20'
                      }`}>
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">安防警铃状态</span>
                        <div className={`text-xl font-extrabold mt-1 ${sensorData.buzz ? 'text-rose-600' : 'text-slate-500'}`}>
                          {sensorData.buzz ? '🚨 INTRUSION / FIRE DETECTED!' : 'SECURITY STATE: SECURED'}
                        </div>
                      </div>

                      {/* controls */}
                      <div className="flex items-center justify-between p-3 bg-white/30 rounded-xl border border-white/20">
                        <span className="text-xs font-bold text-slate-700">突发一键强拉警铃 / 应急消音</span>
                        <label className="relative inline-flex items-center cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={sensorData.buzz}
                            onChange={(e) => executeCommand('buzz', e.target.checked ? 1 : 0)}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-500" />
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Return block */}
                  <div className="pt-4 border-t border-white/10 mt-4 text-center">
                    <button
                      onClick={() => setSelectedDevice(null)}
                      className="w-full py-2 bg-slate-800 text-white rounded-xl text-xs font-extrabold hover:bg-slate-900 transition-all cursor-pointer"
                    >
                      返回全部智能设备
                    </button>
                  </div>

                </div>
              ) : (
                
                // ────────────────── ALL DEVICES OVERVIEW PANEL ──────────────────
                <div className="flex-1 flex flex-col justify-between">
                  <div className="text-[10.5px] font-bold text-slate-400 mb-3 flex items-center gap-1.5 bg-slate-50/50 p-2.5 rounded-xl border border-slate-100">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block" />
                    <span>点击全屋户型图中的设备节点或下方列表查看高级调谐选项</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 max-h-[240px] overflow-y-auto pr-1">
                    
                    {/* Item 1: LED */}
                    <button 
                      onClick={() => setSelectedDevice('light')}
                      className={`p-2.5 rounded-xl border text-left transition-all hover:bg-slate-50 flex items-center justify-between ${
                        (sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500)) ? 'bg-amber-50/40 border-amber-200' : 'bg-white/40 border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Lightbulb className={`w-4 h-4 ${(sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500)) ? 'text-amber-500' : 'text-slate-400'}`} />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">卧室灯光</span>
                          <span className="text-[9px] text-slate-400 block">
                            {sensorData.led === 1 ? '恒亮开启' : sensorData.led === 2 ? '光敏守护' : '已关闭'}
                          </span>
                        </div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${
                        (sensorData.led === 1 || (sensorData.led === 2 && sensorData.light < 1500)) ? 'bg-amber-400' : 'bg-slate-300'
                      }`} />
                    </button>

                    {/* Item 2: Curtain */}
                    <button 
                      onClick={() => setSelectedDevice('curtain')}
                      className={`p-2.5 rounded-xl border text-left transition-all hover:bg-slate-50 flex items-center justify-between ${
                        sensorData.curtain > 0 ? 'bg-purple-50/40 border-purple-200' : 'bg-white/40 border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Tv className={`w-4 h-4 ${sensorData.curtain > 0 ? 'text-purple-500' : 'text-slate-400'}`} />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">智能窗帘</span>
                          <span className="text-[9px] text-slate-400 block">
                            {sensorData.curtain === 1 ? '正在卷开' : sensorData.curtain === 2 ? '正在合拢' : '行程停止'}
                          </span>
                        </div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${
                        sensorData.curtain > 0 ? 'bg-purple-400' : 'bg-slate-300'
                      }`} />
                    </button>

                    {/* Item 3: DHT11 */}
                    <button 
                      onClick={() => setSelectedDevice('dht11')}
                      className="p-2.5 rounded-xl border border-sky-200 bg-sky-50/20 text-left transition-all hover:bg-slate-50 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <Activity className="w-4 h-4 text-sky-500" />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">星闪温湿计</span>
                          <span className="text-[9px] text-sky-600 block font-mono font-bold">
                            {sensorData.temp}°C / {sensorData.humi}%
                          </span>
                        </div>
                      </div>
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    </button>

                    {/* Item 4: Servo Lock */}
                    <button 
                      onClick={() => setSelectedDevice('servo')}
                      className={`p-2.5 rounded-xl border text-left transition-all hover:bg-slate-50 flex items-center justify-between ${
                        sensorData.servo > 10 ? 'bg-purple-50/40 border-purple-200' : 'bg-white/40 border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {sensorData.servo > 10 ? <Unlock className="w-4 h-4 text-purple-500" /> : <Lock className="w-4 h-4 text-slate-400" />}
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">安全门锁</span>
                          <span className="text-[9px] text-slate-400 block">
                            {sensorData.servo > 10 ? '门锁解开' : '严密锁死'}
                          </span>
                        </div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${
                        sensorData.servo > 10 ? 'bg-purple-400' : 'bg-emerald-500'
                      }`} />
                    </button>

                    {/* Item 5: Fan */}
                    <button 
                      onClick={() => setSelectedDevice('fan')}
                      className={`p-2.5 rounded-xl border text-left transition-all hover:bg-slate-50 flex items-center justify-between ${
                        sensorData.motor1 > 0 ? 'bg-indigo-50/40 border-indigo-200' : 'bg-white/40 border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Wind className={`w-4 h-4 ${sensorData.motor1 > 0 ? 'text-indigo-500' : 'text-slate-400'}`} />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">智能新风扇</span>
                          <span className="text-[9px] text-slate-400 block">
                            {sensorData.motor1 === 1 ? '手动运行中' : sensorData.motor1 === 2 ? '温控自动调节' : '风机已停止'}
                          </span>
                        </div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${
                        sensorData.motor1 > 0 ? 'bg-indigo-400' : 'bg-slate-300'
                      }`} />
                    </button>

                    {/* Item 6: Thermal NTC */}
                    <button 
                      onClick={() => setSelectedDevice('ntc')}
                      className={`p-2.5 rounded-xl border text-left transition-all hover:bg-slate-50 flex items-center justify-between ${
                        sensorData.ntc > 45 ? 'bg-rose-50 border-rose-200 animate-pulse' : 'bg-white/40 border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Thermometer className={`w-4 h-4 ${sensorData.ntc > 45 ? 'text-rose-500' : 'text-emerald-500'}`} />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">热敏温度</span>
                          <span className="text-[9px] text-slate-400 block font-mono">
                            {sensorData.ntc}°C
                          </span>
                        </div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${sensorData.ntc > 45 ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                    </button>

                    {/* Item 7: Light Sensor */}
                    <button 
                      onClick={() => setSelectedDevice('lightsensor')}
                      className="p-2.5 rounded-xl border border-slate-200/50 bg-white/40 text-left transition-all hover:bg-slate-50 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <Sun className="w-4 h-4 text-amber-500" />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">环境光照度</span>
                          <span className="text-[9px] text-slate-400 block font-mono">
                            {sensorData.light} Lux
                          </span>
                        </div>
                      </div>
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                    </button>

                    {/* Item 8: Buzzer Alarm */}
                    <button 
                      onClick={() => setSelectedDevice('buzz')}
                      className={`p-2.5 rounded-xl border text-left transition-all hover:bg-slate-50 flex items-center justify-between ${
                        sensorData.buzz ? 'bg-rose-50 border-rose-200 animate-bounce' : 'bg-white/40 border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <ShieldAlert className={`w-4 h-4 ${sensorData.buzz ? 'text-rose-500' : 'text-slate-400'}`} />
                        <div>
                          <span className="text-[11px] font-extrabold text-slate-800 block">安防蜂鸣器</span>
                          <span className="text-[9px] text-slate-400 block">
                            {sensorData.buzz ? '🚨 报警拉响中' : '全天候安全守护'}
                          </span>
                        </div>
                      </div>
                      <span className={`w-2 h-2 rounded-full ${sensorData.buzz ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                    </button>

                  </div>
                </div>
              )}

            </div>

            {/* Environment Trends Chart Card */}
            <div className="glass-panel rounded-2xl p-6 shadow-lg shadow-slate-200/10 flex flex-col justify-between h-[340px] relative">
              <div className="flex items-center justify-between pb-3 border-b border-white/20 mb-3 select-none">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-indigo-600" />
                  <h3 className="text-sm font-extrabold text-slate-800 tracking-tight">星闪上报环境演变趋势</h3>
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Trend charts</span>
              </div>

              {/* Responsive SVG Chart */}
              <div className="flex-1">
                <EnvironmentalChart data={chartData} />
              </div>
            </div>

          </div>
        </section>

      </main>

      {/* Footer credits and information */}
      <footer className="text-center text-xs text-slate-400 mt-14 py-4 border-t border-slate-200/40 select-none">
        <p>基于 <b>STM32F103</b> + <b>WS63 华为星闪模组</b> 设计开发 · 智能硬件控制网关系统</p>
        <p className="mt-1 text-[10px] text-slate-300">© 2026 Smart Home Automation Platform. All Rights Reserved.</p>
      </footer>

    </div>
  );
}
