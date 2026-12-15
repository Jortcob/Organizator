import React from 'react';
import { TextInput as RNTextInput } from 'react-native';

// En iOS/Android en español el teclado decimal escribe coma; se normaliza a punto para que los valores se lean bien.
export const TextInput = React.forwardRef(({ onChangeText, keyboardType, ...props }, ref) => (
    <RNTextInput
        ref={ref}
        keyboardType={keyboardType}
        onChangeText={onChangeText && keyboardType === 'decimal-pad'
            ? (v) => onChangeText(String(v).replace(/,/g, '.'))
            : onChangeText}
        {...props}
    />
));
