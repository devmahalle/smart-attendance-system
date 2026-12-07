import { fireEvent, render, screen } from '@testing-library/react';
import App from './components/App';

jest.mock('./services/socketService', () => ({
  initializeSocket: () => ({ on: jest.fn(), disconnect: jest.fn() }),
}));
jest.mock('./components/CameraCapture', () => ({ classId }) => `Camera for ${classId}`);
jest.mock('./components/PhotoUpload', () => ({ classId }) => `Upload for ${classId}`);
jest.mock('./components/ExcelManager', () => ({ classId }) => `Excel for ${classId}`);
jest.mock('./components/StudentRegistration', () => () => 'Registration form');

test('opens the camera and carries the selected class to uploads and Excel', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /Smart Attendance System/ })).toBeTruthy();
  expect(screen.getByText('Camera for LY14-CC2')).toBeTruthy();

  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'LY14-CC1' } });
  fireEvent.click(screen.getByRole('button', { name: /Photo Upload/ }));
  expect(screen.getByText('Upload for LY14-CC1')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Excel Sheets/ }));
  expect(screen.getByText('Excel for LY14-CC1')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Register Student/ }));
  expect(screen.getByText('Registration form')).toBeTruthy();
});
