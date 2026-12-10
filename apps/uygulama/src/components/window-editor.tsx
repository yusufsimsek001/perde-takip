import {
  DOOR_SIDE_LABELS,
  LAYER_KIND_LABELS,
  ROD_KIND_LABELS,
  ROD_SITUATION_LABELS,
  WINDOW_TYPE_LABELS,
  checkWindow,
  dimensionInfo,
  formatCm,
  glassBalconyTotalWidth,
  isPleatedLayer,
  openingPanelAutoNote,
  requiredDimensions,
  visibleDimensions,
  type DoorSide,
  type LayerKind,
  type RodKind,
  type RodSituation,
  type WindowMeasurement,
  type WindowType,
} from '@perde/core';
import { randomUUID } from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';

import {
  Button,
  Card,
  Choice,
  CmInput,
  Muted,
  Notice,
  SectionTitle,
  StatusBadge,
  TextField,
  Toggle,
} from '@/components/ui';
import { WindowDrawing } from '@/components/window-drawing';
import { useStore } from '@/store/store';
import { colors, radius, space } from '@/theme';

const typeOptions = (Object.keys(WINDOW_TYPE_LABELS) as WindowType[]).map((value) => ({
  value,
  label: WINDOW_TYPE_LABELS[value],
}));
const rodSituationOptions = (Object.keys(ROD_SITUATION_LABELS) as RodSituation[]).map((value) => ({
  value,
  label: ROD_SITUATION_LABELS[value],
}));
const rodKindOptions = (Object.keys(ROD_KIND_LABELS) as RodKind[]).map((value) => ({
  value,
  label: ROD_KIND_LABELS[value],
}));
const doorOptions = (Object.keys(DOOR_SIDE_LABELS) as DoorSide[]).map((value) => ({
  value,
  label: DOOR_SIDE_LABELS[value],
}));

export function WindowEditor({ window: w, wide }: { window: WindowMeasurement; wide: boolean }) {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateWindow);
  const addPanel = useStore((s) => s.addPanel);
  const updatePanel = useStore((s) => s.updatePanel);
  const removePanel = useStore((s) => s.removePanel);
  const addLayer = useStore((s) => s.addLayer);
  const updateLayer = useStore((s) => s.updateLayer);
  const removeLayer = useStore((s) => s.removeLayer);

  const [activeKey, setActiveKey] = useState<string | null>(null);
  const inputs = useRef(new Map<string, TextInputInstance | null>());

  const check = useMemo(() => checkWindow(w, settings.measurement), [w, settings.measurement]);
  const missingKeys = useMemo(() => new Set(check.missing.map((m) => m.key)), [check]);
  const warnKeys = useMemo(() => new Set(check.warnings.flatMap((x) => x.fields)), [check]);
  const required = new Set<string>(requiredDimensions(w.type));

  const select = (key: string) => {
    setActiveKey(key);
    inputs.current.get(key)?.focus();
  };

  const setRef = (key: string) => (el: TextInputInstance | null) => {
    inputs.current.set(key, el);
  };

  const isGlass = w.type === 'glass_balcony';
  const dims = visibleDimensions(w.type);

  const drawing = (
    <Card>
      <WindowDrawing
        window={w}
        activeKey={activeKey}
        missingKeys={missingKeys}
        warnKeys={warnKeys}
        onSelect={select}
        settings={settings.measurement}
      />
      <Muted>Harfe dokunun, ilgili ölçü alanı açılır. Tüm ölçüler cm.</Muted>
    </Card>
  );

  const dimensionFields = (
    <Card>
      <SectionTitle>{isGlass ? 'Kartonpiyer (isteğe bağlı)' : 'Ölçüler'}</SectionTitle>
      <View style={styles.grid}>
        {dims.map((field) => {
          const info = dimensionInfo(field);
          return (
            <View key={field} style={styles.gridCell}>
              <CmInput
                ref={setRef(field)}
                testID={`dim-${field}`}
                letter={info.letter}
                label={info.label}
                hint={info.hint}
                value={w[field]}
                active={activeKey === field}
                missing={required.has(field) && w[field] === null}
                warn={warnKeys.has(field)}
                onFocus={() => setActiveKey(field)}
                onChange={(v) => update(w.id, { [field]: v })}
              />
            </View>
          );
        })}
      </View>
    </Card>
  );

  const panelsCard = isGlass ? (
    <Card>
      <SectionTitle
        right={
          <Button
            small
            title="+ Panel ekle"
            testID="add-panel"
            onPress={() => {
              const id = addPanel(w.id);
              setTimeout(() => select(`panel:${id}:width`), 50);
            }}
          />
        }
      >
        Cam balkon panelleri ({w.panels.length})
      </SectionTitle>
      {w.panels.length === 0 ? (
        <Muted>Panelleri soldan sağa sırayla ekleyin. Yeni panel bir öncekinin ölçüsüyle gelir.</Muted>
      ) : null}
      {w.panels.map((p, i) => {
        const autoNote = openingPanelAutoNote(p, settings.measurement);
        const wKey = `panel:${p.id}:width`;
        const hKey = `panel:${p.id}:height`;
        return (
          <View key={p.id} style={[styles.panel, (activeKey === wKey || activeKey === hKey) && styles.panelActive]}>
            <View style={styles.rowBetween}>
              <Text style={styles.panelTitle}>{i + 1}. panel</Text>
              <Button small variant="danger" title="Sil" onPress={() => removePanel(w.id, p.id)} />
            </View>
            <View style={styles.row}>
              <CmInput
                compact
                ref={setRef(wKey)}
                testID={`panel-${i}-width`}
                label="En"
                value={p.width}
                active={activeKey === wKey}
                missing={p.width === null}
                onFocus={() => setActiveKey(wKey)}
                onChange={(v) => updatePanel(w.id, p.id, { width: v })}
              />
              <CmInput
                compact
                ref={setRef(hKey)}
                testID={`panel-${i}-height`}
                label="Yükseklik"
                value={p.height}
                active={activeKey === hKey}
                missing={p.height === null}
                onFocus={() => setActiveKey(hKey)}
                onChange={(v) => updatePanel(w.id, p.id, { height: v })}
              />
            </View>
            <Toggle
              testID={`panel-${i}-opening`}
              label={`Açılış penceresi (en ${formatCm(settings.measurement.openingPanelDeductionCm)} cm eksik hesaplanır)`}
              value={p.isOpening}
              onChange={(v) => updatePanel(w.id, p.id, { isOpening: v })}
            />
            {autoNote ? <Notice tone="info">{autoNote}</Notice> : null}
            <TextField
              placeholder="Panel notu"
              value={p.note}
              onChangeText={(t) => updatePanel(w.id, p.id, { note: t })}
            />
          </View>
        );
      })}
      {w.panels.length > 0 ? (
        <Text style={styles.total}>
          Toplam hesaplanan en: {formatCm(glassBalconyTotalWidth(w.panels, settings.measurement)) || '—'} cm
        </Text>
      ) : null}
    </Card>
  ) : null;

  const doorCard =
    w.type === 'balcony_door' ? (
      <Card>
        <SectionTitle>Balkon kapısı</SectionTitle>
        <Choice options={doorOptions} value={w.doorSide} onChange={(v) => update(w.id, { doorSide: v })} testIDPrefix="door" />
        <TextField
          placeholder="Kapı tarafında perde toplanma notu"
          value={w.doorNote}
          onChangeText={(t) => update(w.id, { doorNote: t })}
        />
      </Card>
    ) : null;

  const rodCard = (
    <Card>
      <SectionTitle>Korniş</SectionTitle>
      <Choice
        options={rodSituationOptions}
        value={w.rod.situation}
        onChange={(v) => update(w.id, { rod: { ...w.rod, situation: v, unsuitable: v === 'existing' ? w.rod.unsuitable : false } })}
        testIDPrefix="rod-situation"
      />
      <Muted>Çeşidi</Muted>
      <Choice
        options={rodKindOptions}
        value={w.rod.kind}
        onChange={(v) => update(w.id, { rod: { ...w.rod, kind: v } })}
        testIDPrefix="rod-kind"
      />
      {w.rod.situation === 'existing' ? (
        <Toggle
          label="Mevcut sistem uygun değil (değişecek)"
          value={w.rod.unsuitable}
          onChange={(v) => update(w.id, { rod: { ...w.rod, unsuitable: v } })}
        />
      ) : null}
      <TextField
        placeholder="Korniş notu (ör. mevcut korniş sökülecek)"
        value={w.rod.note}
        onChangeText={(t) => update(w.id, { rod: { ...w.rod, note: t } })}
      />
    </Card>
  );

  const bracketCard = (
    <Card>
      <SectionTitle>Aparat</SectionTitle>
      <Choice
        options={[
          { value: 'no', label: 'Gerekmez' },
          { value: 'yes', label: 'Aparat gerekli' },
        ]}
        value={w.bracket.needed === null ? null : w.bracket.needed ? 'yes' : 'no'}
        onChange={(v) => update(w.id, { bracket: { ...w.bracket, needed: v === 'yes' } })}
        testIDPrefix="bracket"
      />
      {w.bracket.needed ? (
        <View style={styles.row}>
          <View style={{ flex: 2 }}>
            <TextField
              label="Aparat tipi"
              placeholder="ör. tavan aparatı"
              value={w.bracket.type}
              onChangeText={(t) => update(w.id, { bracket: { ...w.bracket, type: t } })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <IntField
              label="Adet"
              value={w.bracket.quantity}
              onChange={(n) => update(w.id, { bracket: { ...w.bracket, quantity: n } })}
            />
          </View>
        </View>
      ) : null}
      <Muted>Aparat tipi, katalog modülü gelince katalogdan seçilecek.</Muted>
    </Card>
  );

  const layersCard = (
    <Card>
      <SectionTitle>Katmanlar</SectionTitle>
      <View style={styles.choiceWrap}>
        {(Object.keys(LAYER_KIND_LABELS) as LayerKind[]).map((k) => (
          <Button key={k} small variant="secondary" title={`+ ${LAYER_KIND_LABELS[k]}`} testID={`add-layer-${k}`} onPress={() => addLayer(w.id, k)} />
        ))}
      </View>
      {w.layers.length === 0 ? <Muted>Henüz katman eklenmedi.</Muted> : null}
      {w.layers.map((l) => (
        <View key={l.id} style={styles.layer}>
          <View style={styles.rowBetween}>
            <Text style={styles.panelTitle}>{LAYER_KIND_LABELS[l.kind]}</Text>
            <Button small variant="danger" title="Sil" onPress={() => removeLayer(w.id, l.id)} />
          </View>
          <View style={styles.row}>
            {isPleatedLayer(l.kind) ? (
              <View style={{ flex: 1 }}>
                <DecimalField
                  label="Pile oranı"
                  value={l.pleatRatio}
                  onChange={(n) => updateLayer(w.id, l.id, { pleatRatio: n })}
                />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <IntField label="Kanat sayısı" value={l.panelCount} onChange={(n) => updateLayer(w.id, l.id, { panelCount: n })} />
            </View>
          </View>
          <TextField placeholder="Katman notu" value={l.note} onChangeText={(t) => updateLayer(w.id, l.id, { note: t })} />
        </View>
      ))}
    </Card>
  );

  const notesCard = (
    <Card>
      <SectionTitle>Not ve fotoğraf</SectionTitle>
      <TextField
        multiline
        placeholder="Pencere notu"
        value={w.note}
        testID="window-note"
        onChangeText={(t) => update(w.id, { note: t })}
      />
      <Photos window={w} />
    </Card>
  );

  const issues =
    check.missing.length > 0 || check.warnings.length > 0 ? (
      <View style={{ gap: space.sm }}>
        {check.warnings.map((x) => (
          <Notice key={x.code} tone="warn">
            ⚠ {x.message}
          </Notice>
        ))}
        {check.missing.length > 0 ? (
          <Card style={{ padding: space.md, gap: space.xs }}>
            <Text style={{ fontWeight: '700', color: colors.warn }}>Eksikler ({check.missing.length})</Text>
            {check.missing.map((m) => (
              <Pressable key={m.key} onPress={() => select(m.key)}>
                <Text style={{ color: colors.text, fontSize: 14, paddingVertical: 2 }}>• {m.message}</Text>
              </Pressable>
            ))}
          </Card>
        ) : null}
      </View>
    ) : null;

  const header = (
    <Card>
      <View style={styles.rowBetween}>
        <TextInput
          value={w.name}
          onChangeText={(t) => update(w.id, { name: t })}
          style={styles.nameInput}
          accessibilityLabel="Pencere adı"
        />
        <StatusBadge status={check.status} />
      </View>
      <Choice
        options={typeOptions}
        value={w.type}
        onChange={(v) => {
          update(w.id, { type: v });
          setActiveKey(null);
        }}
        testIDPrefix="type"
      />
      <Muted>
        Ölçüyü alan: {w.measuredBy || settings.userName || '—'}
        {w.measuredAt ? ` · ${formatDateTime(w.measuredAt)}` : ''}
      </Muted>
    </Card>
  );

  if (wide) {
    return (
      <View style={{ gap: space.lg }}>
        {header}
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.lg }}>
            {drawing}
            {issues}
          </View>
          <View style={{ flex: 1, gap: space.lg }}>
            {panelsCard}
            {dimensionFields}
            {doorCard}
            {rodCard}
            {bracketCard}
            {layersCard}
            {notesCard}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: space.lg }}>
      {header}
      {drawing}
      {issues}
      {panelsCard}
      {dimensionFields}
      {doorCard}
      {rodCard}
      {bracketCard}
      {layersCard}
      {notesCard}
    </View>
  );
}

function Photos({ window: w }: { window: WindowMeasurement }) {
  const update = useStore((s) => s.updateWindow);
  const userName = useStore((s) => s.settings.userName);

  const add = async (source: 'camera' | 'library') => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      result = await ImagePicker.launchCameraAsync(opts);
    } else {
      result = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (result.canceled) return;
    const now = new Date().toISOString();
    const photos = result.assets.map((a) => ({ id: randomUUID(), uri: a.uri, takenAt: now, takenBy: userName }));
    update(w.id, { photos: [...w.photos, ...photos] });
  };

  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.row}>
        {Platform.OS !== 'web' ? <Button small variant="secondary" title="Fotoğraf çek" onPress={() => add('camera')} /> : null}
        <Button small variant="secondary" title={Platform.OS === 'web' ? 'Fotoğraf ekle' : 'Galeriden seç'} onPress={() => add('library')} />
      </View>
      {w.photos.length > 0 ? (
        <View style={styles.choiceWrap}>
          {w.photos.map((p) => (
            <View key={p.id} style={{ gap: 2 }}>
              <Image source={{ uri: p.uri }} style={styles.photo} contentFit="cover" />
              <Pressable onPress={() => update(w.id, { photos: w.photos.filter((x) => x.id !== p.id) })}>
                <Text style={{ color: colors.danger, fontSize: 12 }}>Kaldır</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function IntField({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number | null) => void }) {
  return (
    <TextField
      label={label}
      inputMode="numeric"
      keyboardType="number-pad"
      value={value === null ? '' : String(value)}
      onChangeText={(t) => {
        const digits = t.replace(/\D/g, '');
        onChange(digits === '' ? null : Math.min(Number(digits), 999));
      }}
    />
  );
}

function DecimalField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
}) {
  const [text, setText] = useState(formatCm(value));
  return (
    <TextField
      label={label}
      inputMode="decimal"
      keyboardType="decimal-pad"
      value={text}
      onChangeText={(t) => {
        setText(t);
        const clean = t.trim().replace(',', '.');
        if (clean === '') onChange(null);
        else if (/^\d+(\.\d{0,2})?$/.test(clean) && Number(clean) > 0 && Number(clean) <= 10) onChange(Number(clean));
      }}
      onBlur={() => setText(formatCm(value))}
    />
  );
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.sm / 2 },
  gridCell: { width: '50%', padding: space.sm / 2 },
  row: { flexDirection: 'row', gap: space.md, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  panel: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
    backgroundColor: colors.bg,
  },
  panelActive: { borderColor: colors.accent, borderWidth: 2 },
  panelTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  layer: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
    backgroundColor: colors.bg,
  },
  total: { fontSize: 15, fontWeight: '700', color: colors.text },
  nameInput: { flex: 1, minWidth: 0, fontSize: 20, fontWeight: '700', color: colors.text, paddingVertical: 4 },
  photo: { width: 96, height: 96, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
});
