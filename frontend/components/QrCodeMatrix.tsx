import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Rect } from 'react-native-svg';
import { useAppTheme } from '../constants/theme';

interface QrCodeMatrixProps {
  value: string;
  size?: number;
}

/**
 * Renders a scannable QR code using `qrcode` + `react-native-svg` with a quiet zone.
 */
export function QrCodeMatrix({ value, size = 200 }: QrCodeMatrixProps) {
  const { colors } = useAppTheme();

  const matrix = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cells: { x: number; y: number }[] = [];

    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        if (qr.modules.get(y, x)) {
          cells.push({ x, y });
        }
      }
    }

    return { count, cells };
  }, [value]);

  const quiet = 2;
  const viewBoxSize = matrix.count + quiet * 2;

  return (
    <View
      style={[
        styles.frame,
        {
          backgroundColor: '#FFFFFF',
          borderColor: colors.border,
          width: size + 24,
          height: size + 24,
        },
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      >
        <Rect
          x={0}
          y={0}
          width={viewBoxSize}
          height={viewBoxSize}
          fill="#FFFFFF"
        />
        {matrix.cells.map((cell) => (
          <Rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x + quiet}
            y={cell.y + quiet}
            width={1}
            height={1}
            fill="#2B1B14"
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
