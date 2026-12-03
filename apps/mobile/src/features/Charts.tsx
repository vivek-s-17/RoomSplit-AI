// Charts drawn with Victory Native XL (Skia). Plain data in, no money maths here.
import { View } from 'react-native';
import { Bar, CartesianChart, Pie, PolarChart } from 'victory-native';
import { useTheme } from '../theme/ThemeProvider';
import { Text } from '../components/Text';
import { space } from '../theme/tokens';

export function TrendChart({ points }: { points: { label: string; paise: number }[] }) {
  const { colors } = useTheme();
  const data = points.map((p, i) => ({ x: i, y: p.paise }));
  return (
    <View accessible accessibilityLabel={`Spend over ${points.length} months`} style={{ gap: space.xs }}>
      <View style={{ height: 160 }}>
        <CartesianChart data={data} xKey="x" yKeys={['y']} domainPadding={{ left: 20, right: 20, top: 10 }} domain={{ y: [0] }}>
          {({ points: pts, chartBounds }) =>
            pts.y.map((p, i) => (
              <Bar key={i} points={[p]} chartBounds={chartBounds} color={i === pts.y.length - 1 ? colors.primary : colors.surfaceAlt} roundedCorners={{ topLeft: 4, topRight: 4 }} />
            ))
          }
        </CartesianChart>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {points.map((p) => (
          <Text key={p.label} variant="caption" tone="inkMuted">{p.label}</Text>
        ))}
      </View>
    </View>
  );
}

export function CategoryDonut({ slices }: { slices: { label: string; paise: number; color: string }[] }) {
  return (
    <View accessible accessibilityLabel="Spend by category" style={{ height: 180 }}>
      <PolarChart data={slices} labelKey="label" valueKey="paise" colorKey="color">
        <Pie.Chart innerRadius="55%" />
      </PolarChart>
    </View>
  );
}
