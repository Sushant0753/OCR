import React from 'react';

const summaryMarkup = /(\*\*\*.*?\*\*\*|\*\*.*?\*\*|<sup>.*?<\/sup>|<sub>.*?<\/sub>)/g;

const FormattedSummary = ({ text }) => (
  <div className="prose max-w-none">
    {text.split('\n').map((line, lineIndex) => (
      <p key={lineIndex} className="mb-4 last:mb-0">
        {line.split(summaryMarkup).map((part, partIndex) => {
          if (partIndex % 2 === 0) return part;

          if (part.startsWith('***')) return <em key={partIndex}>{part.slice(3, -3)}</em>;
          if (part.startsWith('**')) return <strong key={partIndex}>{part.slice(2, -2)}</strong>;
          if (part.startsWith('<sup>')) return <sup key={partIndex}>{part.slice(5, -6)}</sup>;
          return <sub key={partIndex}>{part.slice(5, -6)}</sub>;
        })}
      </p>
    ))}
  </div>
);

export default FormattedSummary;
