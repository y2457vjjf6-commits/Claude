import { InputHTMLAttributes, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/** Pole hasła z podglądem. Hasło do skrzynki bywa długim ciągiem znaków
 *  z panelu dostawcy — bez podglądu nie widać, że wkleiła się spacja. */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [widoczne, setWidoczne] = useState(false);
  return (
    <span className="password-field">
      <input {...props} type={widoczne ? 'text' : 'password'} spellCheck={false} />
      <button
        type="button"
        className="password-eye"
        aria-label={widoczne ? 'Ukryj hasło' : 'Pokaż hasło'}
        title={widoczne ? 'Ukryj hasło' : 'Pokaż hasło'}
        aria-pressed={widoczne}
        onClick={() => setWidoczne((w) => !w)}
      >
        {widoczne ? <EyeOff className="icon" /> : <Eye className="icon" />}
      </button>
    </span>
  );
}
