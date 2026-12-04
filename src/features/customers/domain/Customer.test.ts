import { describe, expect, it } from 'vitest';
import { Customer, type CustomerProps } from './Customer';
import { groupLegacyCustomers } from './LegacyCustomers';

const props = (over: Partial<CustomerProps> = {}): CustomerProps => ({
  id: 'c1',
  name: 'Mariana Silva',
  phone: '(11) 99999-8888',
  address: 'Rua das Acácias, 120',
  ...over
});

describe('Customer', () => {
  it('normaliza nome, telefone e endereço', () => {
    const c = Customer.create(props({ name: '  Mariana   Silva ', address: '  Retira no ateliê \n' }));
    expect(c.toProps()).toEqual({ id: 'c1', name: 'Mariana Silva', phone: '11999998888', address: 'Retira no ateliê' });
  });

  it.each([
    [{ name: ' ' }, 'Informe o nome da cliente.'],
    [{ name: 'x'.repeat(81) }, 'até 80 caracteres'],
    [{ phone: '9999-8888' }, 'WhatsApp com DDD'],
    [{ address: 'x'.repeat(301) }, 'até 300 caracteres']
  ])('valida ao cadastrar %#', (over, message) => {
    expect(() => Customer.create(props(over))).toThrow(message);
  });

  it('WhatsApp e endereço são opcionais', () => {
    expect(Customer.create(props({ phone: '', address: '' })).phone).toBe('');
  });

  it('restore aceita dados antigos fora do padrão, e a validação volta ao editar', () => {
    const old = Customer.restore(props({ phone: '9999-8888', name: 'x'.repeat(90) }));
    expect(old.phone).toBe('99998888');
    expect(() => old.update({ name: old.name, phone: old.phone, address: '' })).toThrow();
    old.update({ name: 'Mariana', phone: '11999998888', address: '' });
    expect(old.name).toBe('Mariana');
  });

  it('busca por nome, endereço ou telefone sem máscara e sem acentos', () => {
    const c = Customer.create(props({ name: 'Ana Júlia', address: 'Jardim Primavera' }));
    expect(c.matches('')).toBe(true);
    expect(c.matches('julia')).toBe(true);
    expect(c.matches('PRIMAVERA')).toBe(true);
    expect(c.matches('99999-88')).toBe(true);
    expect(c.matches('(11) 9999')).toBe(true);
    expect(c.matches('12')).toBe(false);
    expect(c.matches('mariana')).toBe(false);
  });

  it('busca o telefone colado do WhatsApp, com +55, e pode ignorar o endereço', () => {
    const c = Customer.create(props({ name: 'Ana Silva', address: 'Vila Mariana' }));
    expect(c.matches('+55 11 99999-8888')).toBe(true);
    expect(c.matches('mariana')).toBe(true);
    expect(c.matches('mariana', false)).toBe(false);
    expect(c.matches('silva', false)).toBe(true);
  });

  it('reconhece o mesmo telefone com ou sem 55', () => {
    const c = Customer.create(props());
    expect(c.hasPhone('+55 (11) 99999-8888')).toBe(true);
    expect(c.hasPhone('11 99999-8887')).toBe(false);
    expect(Customer.create(props({ phone: '' })).hasPhone('')).toBe(false);
  });
});

describe('groupLegacyCustomers (pedidos do mais recente ao mais antigo)', () => {
  it('nomes iguais sem diferenciar maiúsculas, acentos e espaços são a mesma cliente', () => {
    const g = groupLegacyCustomers([
      { client: 'Mariana Silva', phone: '11999998888' },
      { client: 'mariana  silva', phone: '' },
      { client: 'Mariána Silva ', phone: '(11) 99999-8888' },
      { client: 'Rafael', phone: '' }
    ]);
    expect(g.customers).toEqual([
      { name: 'Mariana Silva', phone: '11999998888' },
      { name: 'Rafael', phone: '' }
    ]);
    expect(g.customerOf).toEqual([0, 0, 0, 1]);
  });

  it('mesmo nome com telefones diferentes vira uma cliente por telefone (55 não conta)', () => {
    const g = groupLegacyCustomers([
      { client: 'Ana', phone: '11977776666' },
      { client: 'Ana', phone: '5511977776666' },
      { client: 'Ana', phone: '21955554444' }
    ]);
    expect(g.customers).toEqual([
      { name: 'Ana', phone: '11977776666' },
      { name: 'Ana', phone: '21955554444' }
    ]);
    expect(g.customerOf).toEqual([0, 0, 1]);
  });

  it('pedido sem telefone fica com a cliente do pedido mais recente daquele nome que tem telefone', () => {
    const g = groupLegacyCustomers([
      { client: 'Ana', phone: '' },
      { client: 'Ana', phone: '21955554444' },
      { client: 'Ana', phone: '11977776666' }
    ]);
    expect(g.customers[g.customerOf[0]!]).toEqual({ name: 'Ana', phone: '21955554444' });
  });

  it('nunca falha com dado fora do padrão: nome vazio, telefone curto ou com texto', () => {
    const g = groupLegacyCustomers([
      { client: '', phone: 'ligar à tarde 9999-8888' },
      { client: 'x'.repeat(120), phone: '123' }
    ]);
    expect(g.customers).toEqual([
      { name: 'Cliente sem nome', phone: '99998888' },
      { name: 'x'.repeat(120), phone: '123' }
    ]);
  });
});
