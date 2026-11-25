import { StyleSheet, View } from 'react-native';

type Props = {
  onPress: () => void;
  disabled: boolean;
  testID: string;
};

/**
 * The tap area behind a centered dialog, filling its scrim. A tap outside the
 * dialog does what the dialog's Cancel does, and nothing while `disabled`, such
 * as while its work is in flight. It stays out of VoiceOver: each dialog closes
 * for VoiceOver through its own `onAccessibilityEscape` and Cancel button.
 *
 * It is a plain View that takes the touch through the responder system, not a
 * Pressable. On web a Pressable always renders a `tabindex`, and the modal
 * focus trap focuses the first descendant that takes focus, so first focus
 * would land here instead of on the dialog's Cancel.
 */
export function ModalScrim({ onPress, disabled, testID }: Props) {
  return (
    <View
      testID={testID}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onStartShouldSetResponder={() => !disabled}
      onResponderRelease={() => onPress()}
      style={StyleSheet.absoluteFill}
    />
  );
}
