import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Row, Txt } from '@/components/ui';
import { S } from '@/theme';

/** A card's title with a short remark at the end of the line. */
export function CardHead({ title, right }: { title: string; right?: string }) {
  return (
    <Row align="baseline" gap={S.md} style={styles.head}>
      <Txt v="h2" accessibilityRole="header">
        {title}
      </Txt>
      {right ? (
        <Txt v="caption" style={[styles.note, styles.right]}>
          {right}
        </Txt>
      ) : null}
    </Row>
  );
}

/** A helper sentence on or between the cards, a size smaller than a caption. */
export function Note({ children, center, grow }: { children: ReactNode; center?: boolean; grow?: boolean }) {
  return (
    <Txt v="caption" style={[styles.note, center && { textAlign: 'center' }, grow && { flex: 1 }]}>
      {children}
    </Txt>
  );
}

const styles = StyleSheet.create({
  head: { justifyContent: 'space-between' },
  note: { fontSize: 12, lineHeight: 16 },
  right: { flexShrink: 1, textAlign: 'right' },
});
