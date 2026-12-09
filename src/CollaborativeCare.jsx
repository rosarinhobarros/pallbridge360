
import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import {
  Users, CalendarDays, MessageCircle, ClipboardList,
  Plus, RefreshCw, UserRound, Stethoscope, Send,
  LockKeyhole, UsersRound
} from 'lucide-react';

function dateLabel(value) {
  if (!value) return 'Sem data';
  return new Date(value).toLocaleString('pt-PT', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

export default function CollaborativeCare({ patient, profile, session }) {
  const isProfessional = profile?.role === 'professional';
    const canManageCare = isProfessional;

  const [tab, setTab] = useState('team');
  const [team, setTeam] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [messages, setMessages] = useState([]);
  const [plans, setPlans] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [timelineTitle, setTimelineTitle] = useState('');
  const [timelineDescription, setTimelineDescription] = useState('');

  const [message, setMessage] = useState('');
  const [messageScope, setMessageScope] = useState(
    isProfessional ? 'professionals_all' : 'care_team'
  );
  const [recipientId, setRecipientId] = useState('');

  const [planTitle, setPlanTitle] = useState('');
  const [planDescription, setPlanDescription] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('');
  const [itemTitle, setItemTitle] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');

  async function loadData() {
    if (!patient?.id) return;

    setLoading(true);
    setError('');

    const [teamResult, timelineResult, messageResult, planResult] =
      await Promise.all([
        supabase
          .from('patient_team_members')
          .select('member_id, member_role')
          .eq('patient_id', patient.id),

        supabase
          .from('patient_timeline')
          .select('*')
          .eq('patient_id', patient.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('team_messages')
          .select('*')
          .eq('patient_id', patient.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('care_plans')
          .select('*')
          .eq('patient_id', patient.id)
          .order('created_at', { ascending: false })
      ]);

    const firstError = [
      teamResult.error,
      timelineResult.error,
      messageResult.error,
      planResult.error
    ].find(Boolean);

    if (firstError) {
      setError('Não foi possível carregar a informação: ' + firstError.message);
      setLoading(false);
      return;
    }

    const memberIds = [
      patient.id,
      ...(teamResult.data || []).map(member => member.member_id)
    ];

    const uniqueIds = [...new Set(memberIds)];

    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, full_name, role, professional_specialty')
      .in('id', uniqueIds);

    if (profilesError) {
      setError('Não foi possível carregar os membros da equipa: ' + profilesError.message);
      setLoading(false);
      return;
    }

    const profileMap = Object.fromEntries(
      (profiles || []).map(person => [person.id, person])
    );

    const teamList = (teamResult.data || []).map(member => ({
      ...member,
      person: profileMap[member.member_id]
    })).filter(member => member.person);

    setTeam([
      {
        member_id: patient.id,
        member_role: 'patient',
        person: profileMap[patient.id] || patient
      },
      ...teamList
    ]);

    const planData = planResult.data || [];

    setTimeline(timelineResult.data || []);
    setMessages(messageResult.data || []);
    setPlans(planData);

    if (planData.length) {
      const { data: planItems, error: itemsError } = await supabase
        .from('care_plan_items')
        .select('*')
        .in('care_plan_id', planData.map(plan => plan.id))
        .order('created_at', { ascending: false });

      if (itemsError) {
        setError('Não foi possível carregar as intervenções: ' + itemsError.message);
      }

      setItems(planItems || []);
    } else {
      setItems([]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, [patient?.id]);

  async function submitTimeline(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    const { error } = await supabase
      .from('patient_timeline')
      .insert({
        patient_id: patient.id,
        created_by: session.user.id,
        event_type: 'atualizacao',
        title: timelineTitle.trim(),
        description: timelineDescription.trim()
      });

    setSaving(false);

    if (error) {
      setError('Não foi possível publicar na timeline: ' + error.message);
      return;
    }

    setTimelineTitle('');
    setTimelineDescription('');
    setSuccess('Atualização adicionada à timeline.');
    await loadData();
  }

  async function submitMessage(e) {
    e.preventDefault();

    if (messageScope === 'professional_direct' && !recipientId) {
      setError('Escolhe o profissional a quem queres enviar a mensagem.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    const { error } = await supabase
      .from('team_messages')
      .insert({
        patient_id: patient.id,
        author_id: session.user.id,
        message_text: message.trim(),
        message_scope: messageScope,
        recipient_id:
          messageScope === 'professional_direct' ? recipientId : null
      });

    setSaving(false);

    if (error) {
      setError('Não foi possível enviar a mensagem: ' + error.message);
      return;
    }

    setMessage('');
    setRecipientId('');

    setSuccess('Mensagem enviada com sucesso.');
    await loadData();
  }

  async function submitPlan(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    const { error } = await supabase
      .from('care_plans')
      .insert({
        patient_id: patient.id,
        created_by: session.user.id,
        title: planTitle.trim(),
        description: planDescription.trim()
      });

    setSaving(false);

    if (error) {
      setError('Não foi possível criar o plano: ' + error.message);
      return;
    }

    setPlanTitle('');
    setPlanDescription('');
    setSuccess('Plano de cuidados criado.');
    await loadData();
  }

  async function submitItem(e) {
    e.preventDefault();

    if (!selectedPlan) {
      setError('Escolhe primeiro um plano de cuidados.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    const { error } = await supabase
      .from('care_plan_items')
      .insert({
        care_plan_id: selectedPlan,
        created_by: session.user.id,
        assigned_to: assignedTo || null,
        title: itemTitle.trim(),
        description: itemDescription.trim(),
        due_date: dueDate || null
      });

    setSaving(false);

    if (error) {
      setError('Não foi possível adicionar a intervenção: ' + error.message);
      return;
    }

    setItemTitle('');
    setItemDescription('');
    setAssignedTo('');
    setDueDate('');
    setSuccess('Intervenção adicionada ao plano.');
    await loadData();
  }

  async function updateItemStatus(item, status) {
    setError('');
    setSuccess('');

    const { error } = await supabase
      .from('care_plan_items')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', item.id);

    if (error) {
      setError('Não foi possível atualizar a intervenção: ' + error.message);
      return;
    }

    setSuccess('Estado da intervenção atualizado.');
    await loadData();
  }

  const professionals = team.filter(
    member => member.person?.role === 'professional'
  );

  const personName = id => {
    const found = team.find(member => member.member_id === id);
    return found?.person?.full_name || 'Membro da equipa';
  };

  const messageTypeLabel = item => {
    if (item.message_scope === 'professional_direct') {
      return 'Mensagem privada';
    }
    if (item.message_scope === 'care_team') {
      return 'Partilhada com a equipa';
    }
    return 'Todos os profissionais';
  };

  if (loading) {
    return (
      <div className="content-card">
        <p>A carregar equipa e acompanhamento...</p>
      </div>
    );
  }

  return (
    <section className="content-card collaborative-care">
      <div style={{ marginBottom: 20 }}>
        <span className="eyebrow">Acompanhamento integrado</span>
        <h3 style={{ marginTop: 8 }}>
          <Users size={20} style={{ display: 'inline', verticalAlign: 'middle' }}/>
          {' '}Equipa e plano de cuidados
        </h3>
        <p className="muted">
          Informação organizada para facilitar a colaboração no acompanhamento do doente.
        </p>
      </div>

      <div className="collaborative-tabs">
        <button className={tab === 'team' ? 'button' : 'button secondary'} onClick={() => setTab('team')}>
          <Users size={16}/> Equipa
        </button>
        <button className={tab === 'timeline' ? 'button' : 'button secondary'} onClick={() => setTab('timeline')}>
          <CalendarDays size={16}/> Timeline
        </button>
        <button className={tab === 'messages' ? 'button' : 'button secondary'} onClick={() => setTab('messages')}>
          <MessageCircle size={16}/> Comunicação
        </button>
        <button className={tab === 'plans' ? 'button' : 'button secondary'} onClick={() => setTab('plans')}>
          <ClipboardList size={16}/> Plano de cuidados
        </button>
        <button className="button secondary" onClick={loadData} title="Atualizar">
          <RefreshCw size={15}/>
        </button>
      </div>

      {error && <p className="form-message error">{error}</p>}
      {success && <p className="form-message success">{success}</p>}

      {tab === 'team' && (
        <div>
          <h4>Membros associados ao doente</h4>
          <div className="collaborative-list">
            {team.length ? team.map(member => (
              <article className="collaborative-person" key={member.member_id}>
                <div className="collaborative-avatar">
                  {member.person?.role === 'professional'
                    ? <Stethoscope size={21}/>
                    : <UserRound size={21}/>}
                </div>
                <div>
                  <strong>{member.person?.full_name || 'Utilizador'}</strong>
                  <p className="muted">
                    {member.person?.role === 'patient'
                      ? 'Doente'
                      : member.person?.role === 'caregiver'
                        ? 'Cuidador'
                        : member.person?.professional_specialty || 'Profissional de saúde'}
                  </p>
                </div>
              </article>
            )) : <p className="muted">Ainda não existem membros associados.</p>}
          </div>
        </div>
      )}

      {tab === 'timeline' && (
        <div>
          <h4>Histórico partilhado</h4>

                    {canManageCare && (
            <form onSubmit={submitTimeline} className="collaborative-form">
              <label>Título da atualização
                <input
                  value={timelineTitle}
                  onChange={e => setTimelineTitle(e.target.value)}
                  required
                  placeholder="Ex.: Reunião da equipa"
                />
              </label>
              <label>Descrição
                <textarea
                  rows="3"
                  value={timelineDescription}
                  onChange={e => setTimelineDescription(e.target.value)}
                  placeholder="Descreve a atualização..."
                />
              </label>
              <button className="button" disabled={saving}>
                <Plus size={16}/> Publicar atualização
              </button>
            </form>
          )}

          <div className="collaborative-list">
            {timeline.length ? timeline.map(event => (
              <article className="collaborative-event" key={event.id}>
                <div className="event-dot"/>
                <div>
                  <strong>{event.title}</strong>
                  <p>{event.description}</p>
                  <small className="muted">
                    {personName(event.created_by)} · {dateLabel(event.created_at)}
                  </small>
                </div>
              </article>
            )) : <p className="muted">Ainda não existem atualizações na timeline.</p>}
          </div>
        </div>
      )}

      {tab === 'messages' && (
        <div>
          <h4>Comunicação</h4>
          <p className="muted">
            Escolhe quem deve receber a mensagem. As mensagens privadas só são visíveis aos profissionais envolvidos.
          </p>

          <form onSubmit={submitMessage} className="collaborative-form">
            <label>Enviar mensagem para
              <select
                value={messageScope}
                onChange={e => {
                  setMessageScope(e.target.value);
                  setRecipientId('');
                }}
              >
                {isProfessional && (
                  <>
                    <option value="professional_direct">Um profissional específico</option>
                    <option value="professionals_all">Todos os profissionais do doente</option>
                  </>
                )}
                <option value="care_team">Toda a equipa de cuidados</option>
              </select>
            </label>

            {messageScope === 'professional_direct' && (
              <label>Escolher profissional
                <select
                  value={recipientId}
                  onChange={e => setRecipientId(e.target.value)}
                  required
                >
                  <option value="">Selecionar profissional...</option>
                  {professionals
                    .filter(member => member.member_id !== session.user.id)
                    .map(member => (
                      <option key={member.member_id} value={member.member_id}>
                        {member.person.full_name} — {member.person.professional_specialty || 'Profissional de saúde'}
                      </option>
                    ))}
                </select>
              </label>
            )}

            <label>Mensagem
              <textarea
                rows="4"
                value={message}
                onChange={e => setMessage(e.target.value)}
                required
                placeholder="Escreve aqui a tua mensagem..."
              />
            </label>

            <button className="button" disabled={saving}>
              <Send size={16}/> {saving ? 'A enviar...' : 'Enviar mensagem'}
            </button>
          </form>

          <div style={{ marginTop: 28 }}>
            <h4>Mensagens</h4>

            <div className="collaborative-list">
              {messages.length ? messages.map(item => (
                <article className="collaborative-message" key={item.id}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
                    {item.message_scope === 'professional_direct'
                      ? <LockKeyhole size={15}/>
                      : item.message_scope === 'care_team'
                        ? <UsersRound size={15}/>
                        : <Stethoscope size={15}/>}
                    <small className="muted">{messageTypeLabel(item)}</small>
                  </div>

                  <strong>{personName(item.author_id)}</strong>

                  {item.message_scope === 'professional_direct' && (
                    <p className="muted" style={{ margin: '4px 0' }}>
                      Para: {personName(item.recipient_id)}
                    </p>
                  )}

                  <p>{item.message_text}</p>
                  <small className="muted">{dateLabel(item.created_at)}</small>
                </article>
              )) : (
                <p className="muted">
                  Ainda não existem mensagens visíveis para a tua conta.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'plans' && (
        <div>
          <h4>Planos de cuidados</h4>

                    {canManageCare && (
            <form onSubmit={submitPlan} className="collaborative-form">
              <label>Nome do plano
                <input
                  value={planTitle}
                  onChange={e => setPlanTitle(e.target.value)}
                  required
                  placeholder="Ex.: Plano de conforto e bem-estar"
                />
              </label>
              <label>Descrição e objetivos gerais
                <textarea
                  rows="3"
                  value={planDescription}
                  onChange={e => setPlanDescription(e.target.value)}
                  placeholder="Descreve os objetivos do plano..."
                />
              </label>
              <button className="button" disabled={saving}>
                <Plus size={16}/> Criar plano
              </button>
            </form>
          )}

          {plans.map(plan => (
            <article className="collaborative-plan" key={plan.id}>
              <div>
                <strong>{plan.title}</strong>
                <span className="plan-status">{plan.status}</span>
                <p>{plan.description}</p>
                <small className="muted">Criado em {dateLabel(plan.created_at)}</small>
              </div>

                            {canManageCare && (
                <label className="plan-select">
                  Adicionar intervenção a este plano
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setSelectedPlan(plan.id)}
                  >
                    {selectedPlan === plan.id ? 'Plano selecionado' : 'Selecionar plano'}
                  </button>
                </label>
              )}

              {items.filter(item => item.care_plan_id === plan.id).map(item => (
                <div className="collaborative-task" key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.description}</p>
                    <small className="muted">
                      Responsável: {item.assigned_to ? personName(item.assigned_to) : 'Por atribuir'}
                      {item.due_date ? ` · Prazo: ${new Date(item.due_date).toLocaleDateString('pt-PT')}` : ''}
                    </small>
                  </div>
                                    {canManageCare ? (
                    <select
                      value={item.status}
                      onChange={e => updateItemStatus(item, e.target.value)}
                    >
                      <option value="por_iniciar">Por iniciar</option>
                      <option value="em_curso">Em curso</option>
                      <option value="concluido">Concluído</option>
                    </select>
                  ) : (
                    <span className="plan-status">
                      {item.status === 'por_iniciar' ? 'Por iniciar' :
                       item.status === 'em_curso' ? 'Em curso' :
                       item.status === 'concluido' ? 'Concluído' : item.status}
                    </span>
                  )}
                </div>
              ))}
            </article>
          ))}

                    {canManageCare && plans.length > 0 && selectedPlan && (
            <form onSubmit={submitItem} className="collaborative-form">
              <h4>Nova intervenção</h4>
              <label>Intervenção / objetivo
                <input
                  value={itemTitle}
                  onChange={e => setItemTitle(e.target.value)}
                  required
                  placeholder="Ex.: Rever controlo da dor"
                />
              </label>
              <label>Descrição
                <textarea
                  rows="2"
                  value={itemDescription}
                  onChange={e => setItemDescription(e.target.value)}
                  placeholder="Detalhes da intervenção..."
                />
              </label>
              <label>Profissional responsável
                <select value={assignedTo} onChange={e => setAssignedTo(e.target.value)}>
                  <option value="">Por atribuir</option>
                  {professionals.map(member => (
                    <option key={member.member_id} value={member.member_id}>
                      {member.person.full_name} — {member.person.professional_specialty || 'Profissional'}
                    </option>
                  ))}
                </select>
              </label>
              <label>Data prevista
                <input
                  type="date"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                />
              </label>
              <button className="button" disabled={saving}>
                <Plus size={16}/> Adicionar intervenção
              </button>
            </form>
          )}

          {!plans.length && (
            <p className="muted">Ainda não existe nenhum plano de cuidados.</p>
          )}
        </div>
      )}
    </section>
  );
}
