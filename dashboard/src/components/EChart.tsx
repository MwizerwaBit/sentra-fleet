/** ECharts that follows its container size (widgets are resizable). onPick: a click anywhere on the plot → its time. */
import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([LineChart, GridComponent, TooltipComponent, DataZoomComponent, LegendComponent, MarkAreaComponent, MarkLineComponent, CanvasRenderer]);

export function EChart({ option, label, onPick }: { option: echarts.EChartsCoreOption; label: string; onPick?: (ms: number) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current, undefined, { renderer: "canvas" });
    chart.current = c;
    c.getZr().on("click", (e) => {
      if (!pick.current || !c.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY])) return;
      const [ms] = c.convertFromPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY]) as number[];
      pick.current(ms);
    });
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); c.dispose(); };
  }, []);

  useEffect(() => { chart.current?.setOption(option, { notMerge: true }); }, [option]);

  return <div ref={el} role="img" aria-label={label} style={{ width: "100%", height: "100%", minHeight: 160, cursor: onPick ? "crosshair" : undefined }} />;
}
