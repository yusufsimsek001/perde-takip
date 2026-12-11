import {
  formatCm,
  type DimensionField,
  type MeasurementSettings,
  type WindowMeasurement,
} from '@perde/core';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { colors } from '@/theme';

/**
 * Pencere çizimi: önden görünüş (en, yükseklik, kartonpiyer yüksekliği) ve
 * üstten görünüş (kartonpiyer aralığı, duvardan duvara). Harflere dokununca ilgili alan açılır.
 */
export function WindowDrawing({
  window: w,
  activeKey,
  missingKeys,
  warnKeys,
  onSelect,
  settings,
}: {
  window: WindowMeasurement;
  activeKey: string | null;
  missingKeys: Set<string>;
  warnKeys: Set<string>;
  onSelect: (key: string) => void;
  settings: MeasurementSettings;
}) {
  const letterProps = (field: DimensionField) => ({
    active: activeKey === field,
    missing: missingKeys.has(field),
    warn: warnKeys.has(field),
    value: w[field],
    onPress: () => onSelect(field),
  });

  const isGlass = w.type === 'glass_balcony';

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 13, color: colors.textMuted, fontWeight: '600' }}>ÖNDEN GÖRÜNÜŞ</Text>
      <View style={{ width: '100%', aspectRatio: 400 / 300 }}>
        <Svg width="100%" height="100%" viewBox="0 0 400 300">
          {/* Duvar */}
          <Rect x={10} y={20} width={380} height={262} fill={colors.drawingWall} />
          {/* Tavan ve zemin */}
          <Line x1={10} y1={20} x2={390} y2={20} stroke={colors.drawingLine} strokeWidth={2} />
          <Line x1={10} y1={282} x2={390} y2={282} stroke={colors.drawingLine} strokeWidth={2} />
          {/* Kartonpiyer bandı */}
          <Path d="M10 20 H390 V34 Q385 40 378 40 H22 Q15 40 10 34 Z" fill="#CFC6B6" stroke={colors.drawingLine} strokeWidth={1} />

          {isGlass ? (
            <GlassPanels window={w} activeKey={activeKey} missingKeys={missingKeys} onSelect={onSelect} />
          ) : (
            <>
              {/* Pencere / kapı */}
              {w.type === 'balcony_door' ? (
                <G>
                  <Rect x={120} y={70} width={160} height={212} fill={colors.drawingGlass} stroke={colors.drawingLine} strokeWidth={2} />
                  <Line x1={200} y1={70} x2={200} y2={282} stroke={colors.drawingLine} strokeWidth={1.5} />
                  {w.doorSide ? (
                    <Path
                      d={w.doorSide === 'left' ? 'M200 70 L120 176 L200 282' : 'M200 70 L280 176 L200 282'}
                      fill="none"
                      stroke={colors.textMuted}
                      strokeDasharray="5 4"
                    />
                  ) : null}
                </G>
              ) : (
                <G>
                  <Rect x={120} y={70} width={160} height={150} fill={colors.drawingGlass} stroke={colors.drawingLine} strokeWidth={2} />
                  <Line x1={200} y1={70} x2={200} y2={220} stroke={colors.drawingLine} strokeWidth={1.5} />
                  <Rect x={112} y={220} width={176} height={8} fill="#BDB4A3" />
                </G>
              )}

              {/* A: En */}
              <Dim x1={120} y1={56} x2={280} y2={56} />
              <Letter x={200} y={56} letter="A" {...letterProps('width')} labelSide="top" />

              {/* B, C: Yükseklik sol/sağ (kartonpiyer altından zemine) */}
              <Dim x1={70} y1={40} x2={70} y2={282} />
              <Letter x={70} y={160} letter="B" {...letterProps('heightLeft')} labelSide="left" />
              <Dim x1={330} y1={40} x2={330} y2={282} />
              <Letter x={330} y={160} letter="C" {...letterProps('heightRight')} labelSide="right" />
            </>
          )}

          {/* F, G: Kartonpiyer yüksekliği sol/sağ */}
          <Dim x1={28} y1={20} x2={28} y2={40} small />
          <Letter x={28} y={56} letter="F" {...letterProps('corniceHeightLeft')} labelSide="right" />
          <Dim x1={372} y1={20} x2={372} y2={40} small />
          <Letter x={372} y={56} letter="G" {...letterProps('corniceHeightRight')} labelSide="left" />
        </Svg>
      </View>

      <Text style={{ fontSize: 13, color: colors.textMuted, fontWeight: '600' }}>
        ÜSTTEN GÖRÜNÜŞ – KARTONPİYER VE DUVARDAN DUVARA
      </Text>
      <View style={{ width: '100%', aspectRatio: 400 / 160 }}>
        <Svg width="100%" height="100%" viewBox="0 0 400 160">
          {/* Kartonpiyer (tavanda) */}
          <Line x1={10} y1={22} x2={390} y2={22} stroke={colors.drawingLine} strokeWidth={4} />
          <SvgText x={200} y={14} fontSize={11} fill={colors.textMuted} textAnchor="middle">
            Kartonpiyer
          </SvgText>
          {/* Korniş */}
          <Line x1={95} y1={60} x2={305} y2={60} stroke={colors.primary} strokeWidth={3} strokeDasharray="8 5" />
          <SvgText x={200} y={54} fontSize={11} fill={colors.primary} textAnchor="middle">
            Korniş bu aralığa sığmalı
          </SvgText>
          {/* Yan duvarlar */}
          <Rect x={4} y={22} width={8} height={92} fill="#CFC6B6" stroke={colors.drawingLine} />
          <Rect x={388} y={22} width={8} height={92} fill="#CFC6B6" stroke={colors.drawingLine} />
          {/* Pencere duvarı */}
          <Rect x={12} y={100} width={376} height={14} fill="#CFC6B6" stroke={colors.drawingLine} />
          <Rect x={130} y={100} width={140} height={14} fill={colors.drawingGlass} stroke={colors.drawingLine} />
          <SvgText x={200} y={127} fontSize={11} fill={colors.textMuted} textAnchor="middle">
            Pencere duvarı
          </SvgText>
          {/* D, E */}
          <Dim x1={55} y1={22} x2={55} y2={100} />
          <Letter x={55} y={61} letter="D" {...letterProps('corniceGapLeft')} labelSide="right" />
          <Dim x1={345} y1={22} x2={345} y2={100} />
          <Letter x={345} y={61} letter="E" {...letterProps('corniceGapRight')} labelSide="left" />
          {/* H: Duvardan duvara (yan duvardan yan duvara) */}
          <Dim x1={12} y1={145} x2={388} y2={145} />
          <Letter x={110} y={145} letter="H" {...letterProps('wallToWall')} labelSide="top" />
        </Svg>
      </View>
    </View>
  );
}

function Dim({ x1, y1, x2, y2, small }: { x1: number; y1: number; x2: number; y2: number; small?: boolean }) {
  const horizontal = y1 === y2;
  const t = small ? 3 : 5;
  return (
    <G>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={colors.drawingLine} strokeWidth={1.2} />
      {horizontal ? (
        <>
          <Line x1={x1} y1={y1 - t} x2={x1} y2={y1 + t} stroke={colors.drawingLine} strokeWidth={1.2} />
          <Line x1={x2} y1={y2 - t} x2={x2} y2={y2 + t} stroke={colors.drawingLine} strokeWidth={1.2} />
        </>
      ) : (
        <>
          <Line x1={x1 - t} y1={y1} x2={x1 + t} y2={y1} stroke={colors.drawingLine} strokeWidth={1.2} />
          <Line x1={x2 - t} y1={y2} x2={x2 + t} y2={y2} stroke={colors.drawingLine} strokeWidth={1.2} />
        </>
      )}
    </G>
  );
}

function Letter({
  x,
  y,
  letter,
  value,
  active,
  missing,
  warn,
  onPress,
  labelSide,
}: {
  x: number;
  y: number;
  letter: string;
  value: number | null;
  active: boolean;
  missing: boolean;
  warn: boolean;
  onPress: () => void;
  labelSide: 'top' | 'left' | 'right';
}) {
  const fill = active ? colors.accent : warn ? colors.warn : value !== null ? colors.ok : colors.surface;
  const fg = active || warn || value !== null ? '#fff' : colors.text;
  const stroke = active ? colors.accent : missing ? colors.warn : colors.drawingLine;
  const valueText = value !== null ? formatCm(value) : '';
  const lx = labelSide === 'left' ? x - 17 : labelSide === 'right' ? x + 17 : x;
  const ly = labelSide === 'top' ? y - 16 : y + 4;
  const anchor = labelSide === 'left' ? 'end' : labelSide === 'right' ? 'start' : 'middle';
  return (
    <G onPress={onPress}>
      {/* Geniş dokunma alanı */}
      <Circle cx={x} cy={y} r={22} fill="transparent" />
      <Circle
        cx={x}
        cy={y}
        r={active ? 14 : 12}
        fill={fill}
        stroke={stroke}
        strokeWidth={active ? 3 : 1.5}
        strokeDasharray={missing && !active && value === null ? '3 2' : undefined}
      />
      <SvgText x={x} y={y + 4.5} fontSize={13} fontWeight="bold" fill={fg} textAnchor="middle">
        {letter}
      </SvgText>
      {valueText ? (
        <SvgText x={lx} y={ly} fontSize={12} fontWeight="bold" fill={colors.text} textAnchor={anchor}>
          {valueText}
        </SvgText>
      ) : null}
    </G>
  );
}

function GlassPanels({
  window: w,
  activeKey,
  missingKeys,
  onSelect,
}: {
  window: WindowMeasurement;
  activeKey: string | null;
  missingKeys: Set<string>;
  onSelect: (key: string) => void;
}) {
  const n = w.panels.length;
  if (n === 0) {
    return (
      <SvgText x={200} y={165} fontSize={14} fill={colors.textMuted} textAnchor="middle">
        “Panel ekle” ile panelleri sırayla girin
      </SvgText>
    );
  }
  const left = 30;
  const right = 370;
  const pw = (right - left) / n;
  return (
    <G>
      {w.panels.map((p, i) => {
        const x = left + i * pw;
        const key = `panel:${p.id}:width`;
        const active = activeKey === key || activeKey === `panel:${p.id}:height`;
        const missing = missingKeys.has(key) || missingKeys.has(`panel:${p.id}:height`);
        return (
          <G key={p.id} onPress={() => onSelect(key)}>
            <Rect
              x={x + 2}
              y={80}
              width={pw - 4}
              height={180}
              fill={colors.drawingGlass}
              stroke={active ? colors.accent : missing ? colors.warn : colors.drawingLine}
              strokeWidth={active ? 3 : 1.5}
              strokeDasharray={missing && !active ? '4 3' : undefined}
            />
            {p.isOpening ? (
              <Path
                d={`M${x + 2} 80 L${x + pw - 2} 170 L${x + 2} 260`}
                fill="none"
                stroke={colors.accent}
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            ) : null}
            <SvgText x={x + pw / 2} y={100} fontSize={13} fontWeight="bold" fill={colors.text} textAnchor="middle">
              {i + 1}
            </SvgText>
            <SvgText x={x + pw / 2} y={275} fontSize={11} fontWeight="bold" fill={colors.text} textAnchor="middle">
              {p.width !== null ? formatCm(p.width) : '—'}
            </SvgText>
            {p.isOpening ? (
              <SvgText x={x + pw / 2} y={250} fontSize={10} fill={colors.accent} textAnchor="middle">
                AÇILIŞ
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </G>
  );
}
