import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

export default function SearchInput({ value, onChange, placeholder = 'ابحث عن منتج...', delay = 300, id }) {
  const [internal, setInternal] = useState(value || '');

  useEffect(() => {
    setInternal(value || '');
  }, [value]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (onChange) onChange(internal);
    }, delay);
    return () => clearTimeout(t);
  }, [internal, delay, onChange]);

  return (
    <input
      id={id}
      type="search"
      inputMode="search"
      placeholder={placeholder}
      value={internal}
      onChange={(e) => setInternal(e.target.value)}
      aria-label={placeholder}
    />
  );
}

SearchInput.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  delay: PropTypes.number,
  id: PropTypes.string,
};
