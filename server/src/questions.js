import Papa from 'papaparse';
import XLSX from 'xlsx';
import { randomUUID } from 'node:crypto';

function normalize(row) {
  const pick = (...keys) => {
    for (const k of keys) if (row[k] !== undefined && row[k] !== '') return String(row[k]).trim();
    return '';
  };
  const text = pick('question','Question','question text','Question Text');
  const options = [
    pick('optionA','Option A','A','option1','Option 1'),
    pick('optionB','Option B','B','option2','Option 2'),
    pick('optionC','Option C','C','option3','Option 3'),
    pick('optionD','Option D','D','option4','Option 4')
  ];
  let correctAnswer = pick('correctAnswer','Correct Answer','answer','Answer').toUpperCase();
  if (!['A','B','C','D'].includes(correctAnswer)) {
    const idx = options.findIndex(x=>x.toLowerCase()===correctAnswer.toLowerCase());
    if (idx >= 0) correctAnswer = ['A','B','C','D'][idx];
  }
  const errors = [];
  if (!text) errors.push('Missing question text');
  if (options.some(x=>!x)) errors.push('All four options are required');
  if (!['A','B','C','D'].includes(correctAnswer)) errors.push('Correct answer must be A, B, C or D');
  if (new Set(options.map(x=>x.toLowerCase())).size !== 4) errors.push('Answer options must be unique');
  return { id:randomUUID(), text, options, correctAnswer, errors };
}
export async function parseQuestionFile(file) {
  let rows;
  if (file.originalname.toLowerCase().endsWith('.csv')) {
    const parsed = Papa.parse(file.buffer.toString('utf8'), { header:true, skipEmptyLines:true });
    if (parsed.errors.length) throw new Error('CSV parsing failed: '+parsed.errors[0].message);
    rows=parsed.data;
  } else if (/\.(xlsx|xls)$/i.test(file.originalname)) {
    const wb=XLSX.read(file.buffer,{type:'buffer'});
    rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});
  } else throw new Error('Upload a CSV or Excel file.');
  const questions=rows.map(normalize);
  return { questions, valid:questions.filter(q=>q.errors.length===0), invalid:questions.filter(q=>q.errors.length>0) };
}
