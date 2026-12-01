import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/colors';
import { buildAreaChartBars, type AreaComplaintMetric } from '../features/admin/dashboard';

type Props = {
  byArea: readonly AreaComplaintMetric[] | undefined;
  totalComplaints: number | undefined;
};

/** Gráfica de barras horizontales nativa sin librerías externas para Expo Móvil y Web. */
export default function AreaComplaintsChart({ byArea, totalComplaints }: Props) {
  const bars = byArea ? buildAreaChartBars(byArea, totalComplaints ?? 0) : null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Incidencias por Área / Departamento</Text>
      {bars === null ? (
        <Text style={styles.help}>No disponible</Text>
      ) : bars.length === 0 ? (
        <Text style={styles.help}>Sin reportes registrados por área</Text>
      ) : (
        <View style={styles.list}>
          {bars.map((item) => (
            <View key={item.area} style={styles.rowBlock}>
              <View style={styles.headerRow}>
                <Text style={styles.areaName}>{item.area}</Text>
                <Text style={styles.counts}>
                  {item.total} ({item.sharePercent}%)
                </Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    item.hasHighSeverity ? styles.fillAlert : styles.fillNormal,
                    { width: `${item.widthPercent}%` },
                  ]}
                />
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaText}>Activos: {item.active}</Text>
                {item.hasHighSeverity && (
                  <View style={styles.alertBadge}>
                    <Text style={styles.alertBadgeText}>
                      ! {item.highOrCritical} Alta/Crítica
                    </Text>
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    padding: 14,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  title: { color: COLORS.text, fontWeight: '800', fontSize: 15 },
  help: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  list: { gap: 12 },
  rowBlock: { gap: 5 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  areaName: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  counts: {
    color: COLORS.primaryDark,
    fontSize: 12,
    fontWeight: '800',
  },
  track: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  fillNormal: { backgroundColor: COLORS.primary },
  fillAlert: { backgroundColor: COLORS.error },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  metaText: { color: COLORS.textSecondary, fontSize: 11 },
  alertBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FDECEA',
    borderWidth: 1,
    borderColor: COLORS.error,
  },
  alertBadgeText: {
    color: COLORS.error,
    fontSize: 11,
    fontWeight: '700',
  },
});
