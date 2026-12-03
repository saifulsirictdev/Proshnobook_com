// docx ফাইল থেকে প্লেইন টেক্সট আনার হেল্পার — setup page ফিচারে ব্যবহার।
// শুধু টেক্সট প্রয়োজন (প্রশ্ন পার্স করতে), তাই mammoth.extractRawText ব্যবহার করি।
// ব্রাউজার-side রান (client component থেকে ডাকা), তাই mammoth browser entry দিয়ে ডিনামিক import।

export async function docxFileToText(file: File): Promise<string> {
  if (
    !file.type ||
    !/wordprocessingml|msword/i.test(file.type) &&
    !/\.docx?$/i.test(file.name)
  ) {
    throw Error("এটি Word (.docx) ফাইল নয়। .docx ফাইল আপলোড করুন।");
  }
  const mammoth: any = await import("mammoth/mammoth.browser");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const text = (result?.value ?? "").replace(/\r\n/g, "\n");
  if (!text.trim())
    throw Error("docx-এ টেক্সট পাওয়া গেল না। ফাইল পরীক্ষা করে আবার চেষ্টা করুন।");
  return text;
}
