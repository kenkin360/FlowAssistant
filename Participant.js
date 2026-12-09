var Participant=Function.extend(Object, function () {
	var _=this(Participant);
	Participant=_[Participant];

	function Participant(name) {
		_['base'].apply(this, arguments);
		this.Name=name;
	}

	_['public'].Process=function (message, messages, turn, post) {};

	_['public'].Notify=function () {};

	_['public'].Name=null;
});
