import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Admin from './Admin.jsx';

const ok = (data) => Promise.resolve({ ok: true, status: 200, data });
const sistema = (o) => ({ id: 'x', nombre: 'X', descripcion: '', icono: '', url: 'https://x.invalid/', solo_enlace: true, siempre_visible: true, activo: true, solo_para: [], ...o });

describe('Admin', () => {
  it('agrega un sistema con solo la dirección: el nombre sale del sitio', async () => {
    const api = { adminLista: vi.fn(() => ok({ sistemas: [sistema({ id: 'wiki', nombre: 'ECOwiki', solo_enlace: false })] })), adminAlta: vi.fn(() => ok({ sistema: sistema() })) };
    render(<Admin api={api} onVolver={() => {}} onSalir={() => {}} />);
    await screen.findByText('ECOwiki');
    await userEvent.type(screen.getByLabelText(/Dirección web o IP/), '10.0.0.50:8080');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    await waitFor(() => expect(api.adminAlta).toHaveBeenCalledWith({ nombre: '10.0.0.50', descripcion: '', icono: '', solo_para: [], url: '10.0.0.50:8080' }));
  });

  it('muestra el mensaje del servidor si la dirección es inválida', async () => {
    const api = { adminLista: vi.fn(() => ok({ sistemas: [] })), adminAlta: vi.fn(() => Promise.resolve({ ok: false, status: 400, data: { mensaje: 'La dirección no es válida' } })) };
    render(<Admin api={api} onVolver={() => {}} onSalir={() => {}} />);
    await userEvent.type(await screen.findByLabelText(/Dirección web o IP/), 'ftp://x');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La dirección no es válida');
  });
});
