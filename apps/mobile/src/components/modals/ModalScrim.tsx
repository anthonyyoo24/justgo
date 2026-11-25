import { Pressable, StyleSheet } from 'react-native';

type Props = {
  onPress: () => void;
  disabled: boolean;
  testID: string;
};

/**
 * The tap area behind a centered dialog, filling its scrim. A tap outside the
 * dialog does what the dialog's Cancel does, and nothing while `disabled`, such
 * as while its work is in flight. Like the bottom sheets' scrims, it stays out
 * of VoiceOver and keyboard focus: each dialog closes for VoiceOver through its
 * own `onAccessibilityEscape` and Cancel button.
 */
export function ModalScrim({ onPress, disabled, testID }: Props) {
  return (
    <Pressable
      testID={testID}
      accessible={false}
      focusable={false}
      importantForAccessibility="no-hide-descendants"
      disabled={disabled}
      onPress={onPress}
      style={StyleSheet.absoluteFill}
    />
  );
}
