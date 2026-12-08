import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { CARD_STYLE, SPACING } from '@/theme';
import { useTheme } from '@/hooks/useTheme';

interface CardProps {
  children: React.ReactNode;
  elevated?: boolean;
  style?: ViewStyle;
}

export function Card({ children, elevated = false, style }: CardProps) {
  const { tokens } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? tokens.bgElevated : tokens.bgSurface,
          borderColor: tokens.borderSubtle,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: CARD_STYLE.borderRadius,
    borderWidth: CARD_STYLE.borderWidth,
    padding: CARD_STYLE.padding,
    gap: SPACING[3],
  },
});
