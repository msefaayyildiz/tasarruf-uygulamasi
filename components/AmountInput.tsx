import { TextInput, type TextInputProps } from 'react-native';

import { formatAmountInput } from '@/lib/format';

type Props = Omit<TextInputProps, 'value' | 'onChangeText' | 'keyboardType'> & {
  /** Biçimlendirilmiş metin, ör. "1.250,50". Sayıya çevirmek için parseAmount kullan. */
  value: string;
  onChangeValue: (text: string) => void;
};

/** Yazarken binlikleri nokta ile ayıran tutar alanı. */
export function AmountInput({ value, onChangeValue, ...rest }: Props) {
  return (
    <TextInput
      {...rest}
      value={value}
      keyboardType="decimal-pad"
      inputMode="decimal"
      onChangeText={(text) => onChangeValue(formatAmountInput(text, value))}
    />
  );
}
