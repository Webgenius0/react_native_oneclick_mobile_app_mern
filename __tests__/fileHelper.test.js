import { ext, isImage, mimeType } from '../src/helpers/file';

describe('file helpers', () => {
  test('strips query params like ?im=Resize=376 and hash fragments for Carrefour image URLs', () => {
    const carrefourUrl =
      'https://cdn.mafrservices.com/sys-master-root/h01/h02/12345/12345_main.jpg?im=Resize=376';

    expect(ext(carrefourUrl)).toBe('jpg');
    expect(isImage(carrefourUrl)).toBe(true);
    expect(mimeType(carrefourUrl)).toBe('image/jpeg');
  });

  test('handles uppercase extensions, query strings with dots, and hash fragments', () => {
    const url = 'https://cdn.example.com/media/item.PNG?v=1.2.3#preview';

    expect(ext(url)).toBe('PNG');
    expect(isImage(url)).toBe(true);
    expect(mimeType(url)).toBe('image/png');
  });

  test('returns empty/false safely for non-image URLs, extensionless paths, or invalid inputs', () => {
    expect(isImage('https://cdn.example.com/media/product?im=Resize=376')).toBe(false);
    expect(ext('https://cdn.example.com/media/product?im=Resize=376')).toBe('');
    expect(isImage('https://cdn.example.com/doc.pdf?download=1')).toBe(false);
    expect(mimeType('https://cdn.example.com/doc.pdf?download=1')).toBe('application/pdf');
    expect(isImage('')).toBe(false);
    expect(isImage(null)).toBe(false);
    expect(ext(undefined)).toBe('');
    expect(mimeType(null)).toBe(false);
  });
});
