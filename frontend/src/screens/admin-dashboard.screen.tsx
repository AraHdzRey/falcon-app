import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import AreaComplaintsChart from '../components/area-complaints-chart';
import { COLORS } from '../constants/colors';
import { DashboardError, fetchAdminDashboard, visibleComplaintCounts, type AdminDashboardSummary } from '../features/admin/dashboard';

type Props = { name: string; token: string; online: boolean; onNews: () => void;
  onComplaints: () => void; onDirectory: () => void; onProfile: () => void };

export default function AdminDashboardScreen({ name, token, online, onNews, onComplaints, onDirectory, onProfile }: Props) {
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'offline' | 'session' | 'permission' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void fetchAdminDashboard(token).then((value) => {
      if (active) { setSummary(value); setState('ready'); }
    }).catch((error: unknown) => {
      if (!active) return;
      setSummary(null);
      setState(error instanceof DashboardError && (error.kind === 'session' || error.kind === 'permission')
        ? error.kind : error instanceof DashboardError && error.kind === 'network' ? 'offline' : 'error');
    });
    return () => { active = false; };
  }, [token, online, attempt]);

  const retry = () => { setSummary(null); setState('loading'); setAttempt((value) => value + 1); };

  const actions = [
    { title: 'Gestionar Noticias', icon: '▤', action: onNews },
    { title: 'Falcón te escucha', icon: '!', action: onComplaints },
    { title: 'Directorio', icon: '♧', action: onDirectory },
    { title: 'Mi perfil', icon: '♙', action: onProfile },
  ];
  const count = (value: number | undefined) => value === undefined ? 'No disponible' : String(value);
  const complaintCounts = summary ? visibleComplaintCounts(summary.complaints) : null;
  return (
    <View style={styles.root}>
      <View style={styles.welcome}>
        <View style={styles.welcomeText}>
          <Text style={styles.greeting}>¡Hola, {name.trim().split(/\s+/)[0] || 'administrador'}!</Text>
          <Text style={styles.subtitle}>Bienvenido al panel de administración.</Text>
          <Text style={styles.connection}>{online ? 'En línea' : 'Sin conexión'}</Text>
        </View>
        <Pressable onPress={onProfile} accessibilityRole="button" accessibilityLabel="Mi perfil"><Text style={styles.link}>Mi perfil ›</Text></Pressable>
      </View>
      <View style={styles.sectionHeader}><Text style={styles.section}>Resumen general</Text><Pressable onPress={retry} accessibilityRole="button" accessibilityLabel="Actualizar indicadores"><Text style={styles.link}>Actualizar</Text></Pressable></View>
      {state === 'loading' && <View style={styles.message}><ActivityIndicator color={COLORS.primary} /><Text style={styles.help}>Cargando indicadores…</Text></View>}
      {state === 'offline' && <View style={styles.message}><Text style={styles.help}>Sin conexión. Los indicadores no están disponibles sin conexión.</Text><Pressable onPress={retry} accessibilityRole="button"><Text style={styles.link}>Reintentar</Text></Pressable></View>}
      {state === 'session' && <Text style={styles.error}>La sesión expiró o fue revocada. Cierra sesión e inicia nuevamente.</Text>}
      {state === 'permission' && <Text style={styles.error}>Tu cuenta ya no tiene permiso para ver estos indicadores.</Text>}
      {state === 'error' && <View style={styles.message}><Text style={styles.error}>No se pudieron cargar los indicadores.</Text><Pressable onPress={retry} accessibilityRole="button"><Text style={styles.link}>Reintentar</Text></Pressable></View>}
      <View style={styles.grid}>
        <View style={styles.card}><Text style={styles.cardTitle}>Noticias</Text><Text style={styles.metric}>{count(summary?.news.published)}</Text><Text style={styles.help}>Publicadas</Text><Text style={styles.help}>Retiradas: {count(summary?.news.retired)}</Text></View>
        <View style={styles.card}><Text style={styles.cardTitle}>Directorio</Text><Text style={styles.metric}>{count(summary?.directory.active)}</Text><Text style={styles.help}>Colaboradores activos</Text></View>
        <View style={styles.wideCard}><Text style={styles.cardTitle}>Falcón te escucha</Text><Text style={styles.help}>Total de reportes: {count(summary?.complaints.total)}</Text><View style={styles.row}><View><Text style={styles.metric}>{count(complaintCounts?.open)}</Text><Text style={styles.help}>Caso abierto</Text></View><View><Text style={styles.metric}>{count(complaintCounts?.inReview)}</Text><Text style={styles.help}>En revisión</Text></View><View><Text style={styles.metric}>{count(complaintCounts?.closed)}</Text><Text style={styles.help}>Cerrado</Text></View></View>
          <Text style={styles.cardTitle}>Clasificación por categoría</Text>
          {summary && (summary.complaints.categories.length ? summary.complaints.categories.map((category) => <Text key={category.code} style={styles.help}>{category.name}: {category.count}</Text>) : <Text style={styles.help}>Sin reportes</Text>)}
          <Text style={styles.cardTitle}>Tiempo de primera respuesta</Text><Text style={styles.help}>{summary ? 'Sin datos suficientes' : 'No disponible'}</Text>
          <Text style={styles.cardTitle}>Plazo de 72 horas hábiles — provisional</Text>
          <Text style={styles.help}>Casos sin cierre formal. Lunes a viernes, 09:00–18:00, Ciudad de México. No es cumplimiento definitivo de SLA.</Text>
          <Text style={styles.help}>Dentro del plazo: {count(summary?.complaints.businessDeadline.within)} · Vencidos: {count(summary?.complaints.businessDeadline.overdue)}</Text>
          <Text style={styles.help}>Próximo vencimiento: {summary?.complaints.businessDeadline.nextDueAt ? new Date(summary.complaints.businessDeadline.nextDueAt).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' }) : 'No disponible'}</Text>
          <Text style={styles.help}>Gravedad — Baja: {count(summary?.complaints.severity.low)} · Media: {count(summary?.complaints.severity.medium)} · Alta: {count(summary?.complaints.severity.high)} · Crítica: {count(summary?.complaints.severity.critical)} · Sin clasificar: {count(summary?.complaints.severity.unclassified)}</Text>
        </View>
        <AreaComplaintsChart
          byArea={summary?.complaints.byArea}
          totalComplaints={summary?.complaints.total}
        />
      </View>
      {state === 'ready' && summary && summary.news.published === 0 && summary.directory.active === 0 &&
        summary.complaints.open + summary.complaints.inProgress + summary.complaints.resolved + summary.complaints.closed === 0 && <Text style={styles.help}>Todavía no hay datos para mostrar.</Text>}
      <Text style={styles.section}>Accesos rápidos</Text>
      <View style={styles.grid}>{actions.map((item) => <Pressable key={item.title} style={styles.action} onPress={item.action} accessibilityRole="button" accessibilityLabel={item.title}><Text style={styles.icon}>{item.icon}</Text><Text style={styles.actionTitle}>{item.title}</Text><Text style={styles.link}>Abrir ›</Text></Pressable>)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 16 }, welcome: { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  welcomeText: { flex: 1 }, greeting: { color: COLORS.text, fontWeight: '800', fontSize: 19 }, subtitle: { color: COLORS.textSecondary, marginTop: 5, fontSize: 12 },
  connection: { color: COLORS.primaryDark, fontWeight: '700', marginTop: 8, fontSize: 12 }, section: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  card: { width: '48%', minHeight: 115, padding: 14, backgroundColor: COLORS.background, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border },
  wideCard: { width: '100%', padding: 14, backgroundColor: COLORS.background, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, cardTitle: { color: COLORS.text, fontWeight: '800', fontSize: 15 },
  metric: { color: COLORS.primaryDark, fontWeight: '800', fontSize: 20, marginTop: 5 }, help: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  action: { width: '48%', minHeight: 112, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, backgroundColor: COLORS.background, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border },
  icon: { color: COLORS.primary, fontWeight: '700', fontSize: 26 }, actionTitle: { color: COLORS.text, fontWeight: '800', textAlign: 'center' },
  link: { color: COLORS.primaryDark, fontWeight: '700' }, message: { gap: 8, alignItems: 'flex-start' }, error: { color: COLORS.error, fontSize: 12 },
});
