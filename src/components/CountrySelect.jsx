import React from 'react';
import PropTypes from 'prop-types';

export default function CountrySelect({ id, value, onChange, options, placeholder = 'اختر الدولة' }) {
  const opts = options && options.length ? options : [
    'المغرب','الجزائر','تونس','ليبيا','مصر','إسبانيا','فرنسا','ألمانيا','إيطاليا','تركيا','السعودية','الإمارات','قطر','الكويت'
  ];

  return (
    <label htmlFor={id} style={{display:'inline-block'}}>
      <span className="sr-only" style={{position:'absolute',left:-9999}}>اختر الدولة</span>
      <select
        id={id}
        value={value || ''}
        onChange={(e) => onChange && onChange(e.target.value)}
        aria-label={placeholder}
      >
        <option value="">{placeholder}</option>
        {opts.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
    </label>
  );
}

CountrySelect.propTypes = {
  id: PropTypes.string,
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(PropTypes.string),
  placeholder: PropTypes.string,
};
