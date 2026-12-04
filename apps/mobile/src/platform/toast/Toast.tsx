import { Toaster, toast } from 'sonner-native';
import { AccessibilityInfo, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  NoticeCard,
  type NoticeIcon,
} from '../../components/notice/NoticeCard';
import { useNoticeBottom } from '../../components/notice/clearance';
import { useReduceMotion } from '../motion/motion';

function stationaryToast() {
  'worklet';
  return { initialValues: { opacity: 1 }, animations: { opacity: 1 } };
}

// Toasts use the same card as the saving notice, in the same place above the
// tab bar or a screen's bottom buttons, and hide on their own.
export function ToastHost({ channel }: { channel: string }) {
  const reduceMotion = useReduceMotion();
  const bottom = useNoticeBottom();
  return (
    <Toaster
      id={channel}
      position="bottom-center"
      offset={bottom}
      duration={4000}
      fullWindowOverlay={channel !== 'activity-sheet'}
      swipeToDismissDirection="left"
      allowFontScaling
      autoWiggleOnUpdate="never"
      visibleToasts={1}
      animation={
        reduceMotion ? { enter: stationaryToast, exit: stationaryToast } : {}
      }
    />
  );
}
function NoticeToast({ icon, message }: { icon: NoticeIcon; message: string }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <NoticeCard
      icon={icon}
      message={message}
      style={{ width: width - insets.left - insets.right - 32 }}
    />
  );
}
const recoveryMessage = 'Your activity is now saved.';
export function showRecoveryToast(channel: string, id: string) {
  toast.custom(<NoticeToast icon="saved" message={recoveryMessage} />, {
    id,
    toasterId: channel,
  });
  AccessibilityInfo.announceForAccessibility(recoveryMessage);
}
export function dismissActivityToasts() {
  toast.dismiss();
}
/** A short message, marked as a problem unless `icon` says otherwise. */
export function showMessageToast(
  channel: string,
  message: string,
  icon: NoticeIcon = 'alert',
) {
  toast.custom(<NoticeToast icon={icon} message={message} />, {
    toasterId: channel,
  });
  AccessibilityInfo.announceForAccessibility(message);
}
