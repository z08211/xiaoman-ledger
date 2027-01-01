let charts = [];

function make(el, option) {
  if (!el || !window.echarts) return null;
  const old = window.echarts.getInstanceByDom(el);
  if (old) old.dispose();
  const c = window.echarts.init(el);
  c.setOption(option);
  charts.push(c);
  return c;
}

export function disposeCharts() {
  for (const c of charts) { try { c.dispose(); } catch (e) { /* */ } }
  charts = [];
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    for (const c of charts) { try { c.resize(); } catch (e) { /* */ } }
  });
}

export const PALETTE = ['#FF9F5A', '#F6C453', '#7BC8A4', '#6FA8EC', '#E58BB0', '#A48BE0', '#8FBF6A', '#58B8C9', '#D98E73', '#F08A5D', '#9AA5B1'];

const fmtYuan = v => '¥' + Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tooltipDark = {
  backgroundColor: 'rgba(58,46,36,.9)', borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 },
  confine: true,
};

/* hero 里的总余额趋势白底浅色图 */
export function lineTrend(el, labels, values) {
  return make(el, {
    grid: { left: 6, right: 12, top: 12, bottom: 2, containLabel: true },
    tooltip: { trigger: 'axis', ...tooltipDark, formatter: p => `${p[0].axisValue}<br/>总余额 ${fmtYuan(p[0].value)}` },
    xAxis: {
      type: 'category', data: labels, boundaryGap: false,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: '#B0A69C', fontSize: 10, interval: Math.max(0, Math.ceil(labels.length / 5) - 1) },
    },
    yAxis: { type: 'value', show: false, scale: true },
    series: [{
      type: 'line', data: values, smooth: true, symbol: 'none',
      lineStyle: { color: '#F08A3C', width: 2.5 },
      areaStyle: {
        color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(255,159,90,.32)' },
          { offset: 1, color: 'rgba(255,159,90,.02)' },
        ]),
      },
    }],
    animationDuration: 500,
  });
}

/* 环形图；items: [{name, value(元), color}] */
export function donut(el, items, { total } = {}) {
  return make(el, {
    tooltip: { trigger: 'item', ...tooltipDark, formatter: p => `${p.name}<br/>${fmtYuan(p.value)}（${p.percent}%）` },
    series: [{
      type: 'pie',
      radius: ['58%', '82%'],
      center: ['50%', '50%'],
      avoidLabelOverlap: true,
      itemStyle: { borderRadius: 5, borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      labelLine: { show: false },
      emphasis: { scaleSize: 4 },
      data: items.map(i => ({ name: i.name, value: i.value, itemStyle: { color: i.color } })),
    }],
    graphic: total ? [
      { type: 'text', left: 'center', top: '43%', style: { text: '合计', fill: '#A79E97', fontSize: 11, textAlign: 'center' } },
      { type: 'text', left: 'center', top: '51%', style: { text: '¥' + total, fill: '#3B3330', fontSize: 15, fontWeight: 700, textAlign: 'center' } },
    ] : [],
    animationDuration: 450,
  });
}

/* 竖向柱状图；series: [{name, data(元), color}] */
export function bars(el, labels, series) {
  return make(el, {
    color: series.map(s => s.color),
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipDark,
      formatter: ps => ps[0].axisValue + '<br/>' + ps.map(p => `${p.marker} ${p.seriesName} ${fmtYuan(p.value)}`).join('<br/>'),
    },
    legend: series.length > 1
      ? { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, itemGap: 14, textStyle: { color: '#8A7F77', fontSize: 11 } }
      : undefined,
    grid: { left: 6, right: 10, top: 14, bottom: series.length > 1 ? 26 : 4, containLabel: true },
    xAxis: {
      type: 'category', data: labels,
      axisLine: { lineStyle: { color: '#F1E9E0' } }, axisTick: { show: false },
      axisLabel: { color: '#A79E97', fontSize: 10, interval: 'auto' },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#F6EFE7' } },
      axisLabel: { color: '#B5ACA4', fontSize: 10 },
    },
    series: series.map(s => ({
      name: s.name, type: 'bar', data: s.data, barMaxWidth: 13, barGap: '25%',
      itemStyle: { borderRadius: [4, 4, 0, 0] },
    })),
    animationDuration: 450,
  });
}

/* 横向柱状图；cats 从上到下显示，内部反转使其自上而下排布 */
export function hbars(el, cats, series) {
  const cRev = [...cats].reverse();
  return make(el, {
    color: series.map(s => s.color),
    tooltip: {
      trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipDark,
      formatter: ps => ps[0].axisValue + '<br/>' + ps.map(p => `${p.marker} ${p.seriesName} ${fmtYuan(p.value)}`).join('<br/>'),
    },
    legend: series.length > 1
      ? { bottom: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, itemGap: 14, textStyle: { color: '#8A7F77', fontSize: 11 } }
      : undefined,
    grid: { left: 6, right: 14, top: 8, bottom: series.length > 1 ? 26 : 4, containLabel: true },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#F6EFE7' } }, axisLabel: { color: '#B5ACA4', fontSize: 10 } },
    yAxis: { type: 'category', data: cRev, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#6E6560', fontSize: 11 } },
    series: series.map(s => ({
      name: s.name, type: 'bar', data: [...s.data].reverse(), barMaxWidth: 11, barGap: '25%',
      itemStyle: { borderRadius: [0, 4, 4, 0] },
    })),
    animationDuration: 450,
  });
}
